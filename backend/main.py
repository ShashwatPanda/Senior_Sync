import os, sys
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import engine, Base
import models
from seed_data import seed_database
from security import get_allowed_origins
from routers import auth_router, tech_decoder_router, prescription_router, health_chat_router, sign_language_router

# Initialize SQLite tables
Base.metadata.create_all(bind=engine)

# Seed database with initial data
try:
    seed_database()
except Exception as e:
    print(f"Database seed notice: {e}")

app = FastAPI(
    title="Senior Sync API",
    description="Backend API for Senior Sync - AI-Powered Accessibility & Digital Inclusion Platform",
    version="1.0.0"
)

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# Include Routers
app.include_router(auth_router.router)
app.include_router(tech_decoder_router.router)
app.include_router(prescription_router.router)
app.include_router(health_chat_router.router)
app.include_router(sign_language_router.router)

@app.get("/")
def root():
    return {
        "status": "online",
        "app": "Senior Sync API",
        "database": "SQLite (seniorsync.db connected)",
        "modules": [
            "Gen Z & Modern Tech Decoder",
            "Prescription Scanner & Medication Guide",
            "AI Health Chat Assistant",
            "Sign Language Directory"
        ]
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
