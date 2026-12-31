from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.tables import Device, Event, User
from app.schemas.schemas import DeviceCreate, DeviceOut
from app.security import get_current_user
from app.services.device_adapters import get_device_adapter

router = APIRouter(prefix="/api/devices", tags=["Devices"])


@router.get("", response_model=list[DeviceOut])
def list_devices(db: Session = Depends(get_db)):
    rows = db.query(Device).order_by(Device.created_at.desc()).all()
    return [DeviceOut.model_validate(r) for r in rows]


@router.post("", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
def register_device(
    payload: DeviceCreate,
    db: Session = Depends(get_db),
):
    existing = (
        db.query(Device)
        .filter(Device.device_identifier == payload.device_identifier.strip())
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="A device with this identifier already exists.")

    # Always register honestly as disconnected until a live hardware probe succeeds
    dev = Device(
        name=payload.name.strip(),
        device_identifier=payload.device_identifier.strip(),
        device_type=payload.device_type,
        transport=payload.transport,
        status="disconnected",
        config=payload.config,
        packet_count=0,
    )
    db.add(dev)
    db.commit()
    db.refresh(dev)
    return DeviceOut.model_validate(dev)


@router.get("/{device_id}", response_model=DeviceOut)
def get_device(device_id: str, db: Session = Depends(get_db)):
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found.")
    return DeviceOut.model_validate(dev)


@router.post("/{device_id}/probe")
def probe_device(device_id: str, db: Session = Depends(get_db)):
    """Actively probe the configured hardware transport. Never fakes a connection."""
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found.")
    adapter = get_device_adapter(dev.transport)
    result = adapter.probe(dev.config or {})
    dev.status = result.status
    if not result.connected:
        db.add(
            Event(
                event_type="device_disconnected",
                severity="info",
                title=f"Device '{dev.name}' not connected",
                description=result.message,
                metadata_json={"device_id": dev.id, "transport": dev.transport},
            )
        )
    db.commit()
    return {
        "device_id": dev.id,
        "connected": result.connected,
        "status": result.status,
        "message": result.message,
        "details": result.details,
    }


@router.delete("/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_device(
    device_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found.")
    db.delete(dev)
    db.commit()
    return None
