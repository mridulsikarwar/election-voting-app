import os
import sys

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from routers.voter import router as voter_router
from routers.admin import router as admin_router
from routers.superadmin import router as superadmin_router
import database as db

app = FastAPI(
    title="Election Voting App API",
    description="Secure Election Voting Web Application with Role-Based Portals & Real-Time SQLite Database",
    version="2.0.0"
)

# Ensure uploads directory exists and mount for direct static access
project_root = os.path.dirname(BACKEND_DIR)
uploads_dir = os.path.join(project_root, "data", "uploads")
os.makedirs(uploads_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=uploads_dir), name="uploads")

# Register database startup schema check & threadpool capacity
@app.on_event("startup")
async def on_startup():
    try:
        import anyio
        anyio.to_thread.current_default_thread_limiter().total_tokens = 60
    except Exception:
        pass
    try:
        db.init_db()
    except Exception as e:
        print(f"Startup init_db notice: {e}")

# Configure CORS universally for any Vercel domain or local dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    import traceback
    traceback.print_exc()
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc)},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
        }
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

