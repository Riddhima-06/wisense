from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.tables import Event, User
from app.schemas.schemas import EventOut
from app.security import get_optional_user

router = APIRouter(prefix="/api/events", tags=["Events"])


@router.get("", response_model=list[EventOut])
def list_events(
    event_type: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    acknowledged: Optional[bool] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    q = db.query(Event)
    if event_type:
        q = q.filter(Event.event_type == event_type)
    if severity:
        q = q.filter(Event.severity == severity)
    if acknowledged is not None:
        q = q.filter(Event.acknowledged.is_(acknowledged))
    rows = q.order_by(Event.created_at.desc()).limit(limit).all()
    return [EventOut.model_validate(r) for r in rows]


@router.patch("/{event_id}/acknowledge", response_model=EventOut)
def acknowledge_event(
    event_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    ev = db.query(Event).filter(Event.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    ev.acknowledged = True
    ev.acknowledged_at = datetime.now(timezone.utc)
    ev.acknowledged_by_id = current_user.id if current_user else None
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return EventOut.model_validate(ev)
