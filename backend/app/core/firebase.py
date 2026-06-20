import os
import firebase_admin
from firebase_admin import credentials

def init_firebase():
    """
    Initializes the Firebase Admin SDK using the service account credentials file.
    Checks multiple possible locations for the credentials JSON file.
    """
    # Check if Firebase is already initialized
    if firebase_admin._apps:
        print("✅ Firebase Admin SDK already initialized")
        return

    # Production level: First check if credentials are provided directly as a JSON string in environment variables
    # (prevents having to commit or mount sensitive JSON files in production)
    from backend.app.core.config import settings
    cred_json = settings.FIREBASE_CREDENTIALS_JSON
    if cred_json:
        try:
            import json
            cred_dict = json.loads(cred_json)
            cred = credentials.Certificate(cred_dict)
            firebase_admin.initialize_app(cred)
            print("✅ Firebase Admin SDK Initialized using settings.FIREBASE_CREDENTIALS_JSON")
            return
        except Exception as e:
            print(f"❌ Failed to initialize Firebase with FIREBASE_CREDENTIALS_JSON: {e}")

    # Fallback to checking potential credential file paths (for local dev)
    env_path = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH")
    possible_paths = [
        env_path,
        "backend/firebase-service-account.json",
        "firebase-service-account.json",
        "../firebase-service-account.json"
    ]

    cred_path = None
    for path in possible_paths:
        if path and os.path.exists(path):
            cred_path = path
            break

    if cred_path:
        try:
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred)
            print(f"✅ Firebase Admin SDK Initialized using: {cred_path}")
        except Exception as e:
            print(f"❌ Failed to initialize Firebase with {cred_path}: {e}")
    else:
        print("⚠️ Firebase service account credentials not found (tried env var and files). Push notifications will be disabled.")

