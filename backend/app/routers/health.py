from fastapi import APIRouter

router = APIRouter()

VERSION = "0.1.0"


@router.get("/health")
def health() -> dict:
    return {"data": {"status": "ok", "version": VERSION}, "error": None}
