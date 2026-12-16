from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from database import get_db
import models, schemas
from services.ocr_service import OCRService

router = APIRouter(prefix="/api/prescriptions", tags=["Prescription Scanner & Guide"])

@router.get("/user/{user_id}", response_model=List[schemas.PrescriptionResponse])
def get_user_prescriptions(user_id: int, db: Session = Depends(get_db)):
    records = db.query(models.PrescriptionRecord).filter(models.PrescriptionRecord.user_id == user_id).all()
    return records

@router.post("/scan", response_model=schemas.PrescriptionResponse)
async def scan_prescription(
    user_id: int = Form(...),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db)
):
    contents = await file.read() if file else b""
    filename = file.filename if file else "sample_prescription.jpg"

    ocr_result = OCRService.process_prescription_image(contents, filename)

    record = models.PrescriptionRecord(
        user_id=user_id,
        doctor_name=ocr_result["doctor_name"],
        clinic_or_hospital=ocr_result["clinic_or_hospital"],
        raw_ocr_text=ocr_result["raw_ocr_text"],
        image_path=filename,
        notes=ocr_result["notes"]
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    for med in ocr_result["medicines"]:
        med_db = models.PrescriptionMedicine(
            prescription_id=record.prescription_id,
            medicine_name=med["medicine_name"],
            dosage=med["dosage"],
            frequency=med["frequency"],
            timing=med["timing"],
            purpose=med["purpose"],
            safety_warning=med.get("safety_warning"),
            duration_days=med.get("duration_days", 30)
        )
        db.add(med_db)
    
    db.commit()
    db.refresh(record)
    return record
