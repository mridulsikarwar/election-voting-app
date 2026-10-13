import os
import time
import hashlib
import re
from typing import Dict, Any, Optional
import httpx

# Try loading from .env if python-dotenv is present
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass


def get_cloudinary_config() -> Dict[str, Optional[str]]:
    """
    Parse Cloudinary settings from CLOUDINARY_URL or individual env variables.
    """
    cloud_name = os.getenv("CLOUDINARY_CLOUD_NAME")
    api_key = os.getenv("CLOUDINARY_API_KEY")
    api_secret = os.getenv("CLOUDINARY_API_SECRET")
    upload_preset = os.getenv("CLOUDINARY_UPLOAD_PRESET")

    cloudinary_url = os.getenv("CLOUDINARY_URL")
    if cloudinary_url and not (cloud_name and api_key and api_secret):
        # Format: cloudinary://api_key:api_secret@cloud_name
        match = re.match(r"cloudinary://([^:]+):([^@]+)@(.+)", cloudinary_url.strip())
        if match:
            api_key = match.group(1)
            api_secret = match.group(2)
            cloud_name = match.group(3)

    return {
        "cloud_name": cloud_name,
        "api_key": api_key,
        "api_secret": api_secret,
        "upload_preset": upload_preset,
    }


def is_cloudinary_configured() -> bool:
    config = get_cloudinary_config()
    # Configured if we have cloud_name and either upload_preset OR (api_key and api_secret)
    return bool(config["cloud_name"] and (config["upload_preset"] or (config["api_key"] and config["api_secret"])))


def upload_image_to_cloudinary(
    file_bytes: bytes,
    filename: str = "candidate.jpg",
    content_type: str = "image/jpeg",
    folder: str = "election_candidates"
) -> Dict[str, Any]:
    """
    Upload an image file to Cloudinary via REST API.
    If Cloudinary credentials are not configured, falls back to local data/uploads storage.
    """
    config = get_cloudinary_config()
    cloud_name = config["cloud_name"]

    # 1. Attempt Cloudinary upload if cloud_name is configured
    if cloud_name:
        endpoint = f"https://api.cloudinary.com/v1_1/{cloud_name}/image/upload"
        timestamp = str(int(time.time()))

        data = {
            "folder": folder
        }
        
        if config["upload_preset"]:
            # Unsigned upload with preset
            data["upload_preset"] = config["upload_preset"]
        elif config["api_key"] and config["api_secret"]:
            # Signed upload
            data["api_key"] = config["api_key"]
            data["timestamp"] = timestamp
            
            # Signature calculation: parameters sorted alphabetically
            to_sign = f"folder={folder}&timestamp={timestamp}{config['api_secret']}"
            signature = hashlib.sha1(to_sign.encode("utf-8")).hexdigest()
            data["signature"] = signature

        try:
            files = {
                "file": (filename, file_bytes, content_type)
            }
            with httpx.Client(timeout=25.0) as client:
                res = client.post(endpoint, data=data, files=files)
                res_json = res.json()
                if res.status_code == 200 and "secure_url" in res_json:
                    return {
                        "success": True,
                        "url": res_json["secure_url"],
                        "provider": "cloudinary",
                        "public_id": res_json.get("public_id"),
                        "message": "Uploaded to Cloudinary successfully."
                    }
                else:
                    error_msg = res_json.get("error", {}).get("message", res.text)
                    print(f"[CLOUDINARY] Upload API notice ({res.status_code}): {error_msg}")
        except Exception as e:
            print(f"[CLOUDINARY] Upload exception: {e}")

    # 2. Local Fallback storage
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    project_root = os.path.dirname(backend_dir)
    uploads_dir = os.path.join(project_root, "data", "uploads")
    os.makedirs(uploads_dir, exist_ok=True)

    safe_name = re.sub(r"[^a-zA-Z0-9_\.-]", "_", filename)
    unique_filename = f"cand_{int(time.time() * 1000)}_{safe_name}"
    file_path = os.path.join(uploads_dir, unique_filename)

    with open(file_path, "wb") as f:
        f.write(file_bytes)

    local_url = f"/uploads/{unique_filename}"
    return {
        "success": True,
        "url": local_url,
        "provider": "local",
        "message": "Saved locally. For cloud hosting, configure CLOUDINARY_CLOUD_NAME and CLOUDINARY_UPLOAD_PRESET in your .env file."
    }
