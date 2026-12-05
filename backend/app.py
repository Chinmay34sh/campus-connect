import os
from uuid import UUID

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from postgrest import APIError
from supabase import Client, create_client

load_dotenv()

app = Flask(__name__)
supabase: Client = create_client(
    os.environ["SUPABASE_URL"], os.environ["SUPABASE_PUBLISHABLE_KEY"]
)


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


def database_error(error):
    return jsonify({"error": getattr(error, "message", str(error))}), 500


@app.get("/")
def index():
    return jsonify({"message": "Campus Connect API is running"})


@app.get("/api/events")
def list_events():
    try:
        result = supabase.table("events").select("*").execute()
        return jsonify(result.data), 200
    except APIError as error:
        return database_error(error)


@app.get("/api/users")
def list_users():
    """Search users for the no-auth identity selector."""
    search = request.args.get("search", "").strip().lower()
    try:
        result = supabase.table("users").select("id, email, role").execute()
        users = result.data
        if search:
            users = [
                user for user in users
                if search in str(user.get("id", "")).lower()
                or search in str(user.get("email", "")).lower()
            ]
        return jsonify(users), 200
    except APIError as error:
        return database_error(error)


@app.get("/api/events/<event_id>")
def event_details(event_id):
    try:
        result = supabase.table("events").select("*").eq("id", event_id).limit(1).execute()
        if not result.data:
            return jsonify({"error": "Event not found"}), 404
        return jsonify(result.data[0]), 200
    except APIError as error:
        return database_error(error)


@app.post("/api/registrations")
def create_registration():
    """Create a registration; provision a user when auth is intentionally absent."""
    payload = request.get_json(silent=True) or {}
    user_id, event_id = payload.get("user_id"), payload.get("event_id")
    if not user_id or not event_id:
        return jsonify({"error": "user_id and event_id are required"}), 400
    try:
        UUID(str(user_id))
    except ValueError:
        return jsonify({"error": "user_id must be a valid UUID"}), 400

    try:
        event_result = (
            supabase.table("events")
            .select("id, capacity")
            .eq("id", event_id)
            .limit(1)
            .execute()
        )
        if not event_result.data:
            return jsonify({"error": "Event not found"}), 404

        # This app deliberately has no authentication. Ensure the FK target
        # exists before inserting the registration.
        user_result = (
            supabase.table("users")
            .select("id")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
        if not user_result.data:
            email = payload.get("email") or f"{str(user_id)[:8]}@campus.local"
            role = payload.get("role") or "student"
            supabase.table("users").insert(
                {"id": user_id, "email": email, "role": role}
            ).execute()

        duplicate = (
            supabase.table("registrations")
            .select("id")
            .eq("user_id", user_id)
            .eq("event_id", event_id)
            .limit(1)
            .execute()
        )
        if duplicate.data:
            return jsonify({"error": "User is already registered for this event"}), 409

        capacity = event_result.data[0].get("capacity")
        registrations = (
            supabase.table("registrations")
            .select("id", count="exact")
            .eq("event_id", event_id)
            .execute()
        )
        if capacity is not None and (registrations.count or 0) >= capacity:
            return jsonify({"error": "Event capacity has been reached"}), 409

        created = (
            supabase.table("registrations")
            .insert({"user_id": user_id, "event_id": event_id})
            .execute()
        )
        return jsonify(created.data[0]), 201
    except APIError as error:
        return database_error(error)


@app.get("/api/me/registrations")
def my_registrations():
    user_id = request.args.get("user_id")
    if not user_id:
        return jsonify({"error": "user_id query parameter is required"}), 400
    try:
        result = supabase.table("registrations").select("*").eq("user_id", user_id).execute()
        return jsonify(result.data), 200
    except APIError as error:
        return database_error(error)


@app.get("/api/events/<event_id>/registrations")
def event_registrations(event_id):
    try:
        event_result = (
            supabase.table("events").select("id").eq("id", event_id).limit(1).execute()
        )
        if not event_result.data:
            return jsonify({"error": "Event not found"}), 404
        result = (
            supabase.table("registrations").select("*").eq("event_id", event_id).execute()
        )
        return jsonify(result.data), 200
    except APIError as error:
        return database_error(error)


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", "5000")),
        debug=False,
    )
