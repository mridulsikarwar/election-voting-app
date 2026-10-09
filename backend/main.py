import os
import sys

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers.voter import router as voter_router
from routers.admin import router as admin_router
from routers.superadmin import router as superadmin_router
import database as db

app = FastAPI(
    title="Election Voting App API",
    description="Secure Election Voting Web Application with Role-Based Portals & Real-Time SQLite Database",
    version="2.0.0"
)

# Configure CORS
allowed_origins = [
    os.getenv("FRONTEND_URL", "https://election-voting-82eyg5k9j-mridulsikarwar.vercel.app"),
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API Routers
app.include_router(voter_router)
app.include_router(admin_router)
app.include_router(superadmin_router)


@app.get("/")
def root_endpoint():
    return {
        "status": "online",
        "app": "Campus Multi-Club Digital Voting Backend (FastAPI)",
        "version": "2.1.0",
        "endpoints": {
            "voter_clubs": "/api/voter/clubs",
            "voter_check": "/api/voter/check-eligibility",
            "voter_campus_ballot": "/api/voter/campus-ballot",
            "voter_cast_multi": "/api/voter/cast-multi-vote",
            "voter_cast": "/api/voter/cast-vote",
            "admin_login": "/api/admin/login",
            "admin_campuses": "/api/admin/campuses",
            "admin_dashboard": "/api/admin/dashboard-data"
        }
    }


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)

