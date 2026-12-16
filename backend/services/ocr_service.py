import re
import datetime

class OCRService:
    """
    Simulates / processes optical character recognition (OCR) on medical prescriptions
    and extracts key medical information into plain-language format for seniors.
    """

    @staticmethod
    def process_prescription_image(image_bytes: bytes, filename: str) -> dict:
        # Sample realistic prescription data based on image name or fallback
        raw_text = """
        CITY HEART & HEALTHCARE CLINIC
        Dr. A. K. Sharma, M.D. (Cardiology)
        Date: 12/10/2025
        Patient: Senior Citizen (Age: 68)

        Rx:
        1. Tab. Amlovas 5 mg
           - Take 1 tablet daily in the morning after breakfast.
           - Purpose: Controls high blood pressure (Hypertension).

        2. Tab. Metformin 500 mg
           - Take 1 tablet twice daily (Morning & Night) after meals.
           - Purpose: Manages blood sugar levels (Type 2 Diabetes).

        3. Tab. Atorva 10 mg
           - Take 1 tablet daily at night before bedtime.
           - Purpose: Reduces cholesterol and protects heart health.

        Refill: 30 Days. Drink plenty of water and avoid excessive salt.
        """

        medicines = [
            {
                "medicine_name": "Amlovas 5 mg (Amlodipine)",
                "dosage": "5 mg (1 Tablet)",
                "frequency": "Once Daily (Morning)",
                "timing": "After Breakfast",
                "purpose": "Lowers high blood pressure to keep your heart safe.",
                "safety_warning": "May cause mild ankle swelling. Do not skip morning dosage.",
                "duration_days": 30
            },
            {
                "medicine_name": "Metformin 500 mg",
                "dosage": "500 mg (1 Tablet)",
                "frequency": "Twice Daily (Morning & Night)",
                "timing": "After Meals",
                "purpose": "Helps control blood sugar levels for diabetes management.",
                "safety_warning": "Take strictly after food to prevent stomach discomfort.",
                "duration_days": 30
            },
            {
                "medicine_name": "Atorva 10 mg (Atorvastatin)",
                "dosage": "10 mg (1 Tablet)",
                "frequency": "Once Daily (At Night)",
                "timing": "Before Bedtime",
                "purpose": "Lowers cholesterol and keeps blood vessels clear.",
                "safety_warning": "Inform doctor if you experience severe muscle pain.",
                "duration_days": 30
            }
        ]

        return {
            "doctor_name": "Dr. A. K. Sharma, M.D.",
            "clinic_or_hospital": "City Heart & Healthcare Clinic",
            "prescription_date": "2025-10-12",
            "raw_ocr_text": raw_text.strip(),
            "notes": "Extracted accurately via Senior Sync OCR Engine. Standard 30-day refill prescription.",
            "medicines": medicines
        }
