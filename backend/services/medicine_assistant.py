"""
SeniorSync Medicine & Prescription Understanding Assistant
Powered by Google GenAI (Gemini) with robust offline senior clinical fallback.
"""

import os
import sys
import json
import base64
import io
import time
from typing import Optional, Dict, Any
from security import get_gemini_api_key

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

try:
    from PIL import Image
except ImportError:
    Image = None

try:
    from google import genai
except ImportError:
    genai = None

# Comprehensive Built-in Clinical Knowledge Base for Seniors (Offline mode)
BUILTIN_MEDICINE_KNOWLEDGE = {
    # Common Doctor Prescription Abbreviations
    "abbreviations": {
        "po": "By mouth (swallowed with water)",
        "tid": "Three times a day (spread out morning, afternoon, evening)",
        "bid": "Two times a day (usually 12 hours apart, e.g. breakfast and dinner)",
        "qid": "Four times a day",
        "prn": "Take only as needed when symptoms occur, not continuously",
        "od": "Once daily (same time each day)",
        "bd": "Twice daily",
        "ac": "Before meals (on an empty stomach)",
        "pc": "After meals (with or right after food)",
        "qhs": "At bedtime (before sleeping)",
        "stat": "Immediately / right away"
    },

    # Core Senior Medications
    "medications": {
        "amlovas": {
            "name": "Amlovas (Amlodipine)",
            "purpose": "Lowers high blood pressure and relaxes blood vessels so your heart pumps easier.",
            "timing": "Once daily, preferably in the morning at the same time every day.",
            "food_rule": "Can be taken with or without food. Avoid drinking grapefruit juice as it increases drug levels.",
            "common_side_effects": "Mild ankle swelling, dizziness when standing up quickly, or mild flushing.",
            "warning": "Do not stop taking this medication abruptly even if your blood pressure feels normal."
        },
        "amlodipine": {
            "name": "Amlodipine (Norvasc / Amlovas)",
            "purpose": "Calcium channel blocker that relaxes blood vessels and relieves high blood pressure and chest pain.",
            "timing": "Once daily, morning with water.",
            "food_rule": "Take with or without food. Avoid grapefruit.",
            "common_side_effects": "Swollen feet or ankles, lightheadedness.",
            "warning": "Sit on the edge of the bed for a minute before standing up to prevent dizziness."
        },
        "metformin": {
            "name": "Metformin (Glucophage / Glycomet)",
            "purpose": "Controls blood sugar in Type 2 Diabetes by helping your body use insulin more effectively.",
            "timing": "Take with or immediately after meals (breakfast and dinner).",
            "food_rule": "Always take with food to prevent an upset stomach, nausea, or cramps.",
            "common_side_effects": "Mild metallic taste, stomach fullness, or soft stools during the first few weeks.",
            "warning": "Drink plenty of water. If having medical tests involving iodine contrast dyes, inform your doctor in advance."
        },
        "atorvastatin": {
            "name": "Atorvastatin (Lipitor / Storvas)",
            "purpose": "Lowers LDL ('bad') cholesterol and reduces the risk of heart attacks and stroke.",
            "timing": "Once daily at night / bedtime, as the liver produces most cholesterol while you sleep.",
            "food_rule": "Take with or without food. Avoid large amounts of grapefruit juice.",
            "common_side_effects": "Mild muscle aches, headache, or mild digestive discomfort.",
            "warning": "Report unexplained muscle pain or tenderness to your doctor right away."
        },
        "aspirin": {
            "name": "Low-Dose Aspirin (Ecosprin 75mg / 81mg)",
            "purpose": "A blood-thinner that prevents blood clots, protecting against heart attacks and strokes.",
            "timing": "Once daily after food.",
            "food_rule": "Always take after a meal with a full glass of water to protect your stomach lining.",
            "common_side_effects": "Mild stomach irritation or easier bruising.",
            "warning": "Do not combine with ibuprofen or other pain NSAIDs without your doctor's explicit approval."
        },
        "omeprazole": {
            "name": "Omeprazole (Prilosec / Omez)",
            "purpose": "Reduces stomach acid to treat acid reflux, heartburn, and stomach ulcers.",
            "timing": "Take 30 to 60 minutes BEFORE breakfast in the morning on an empty stomach.",
            "food_rule": "Swallow capsule whole with water. Do not crush or chew.",
            "common_side_effects": "Headache, mild stomach discomfort, or constipation.",
            "warning": "If taking long-term, consult your doctor about monitoring magnesium and calcium levels."
        },
        "paracetamol": {
            "name": "Paracetamol / Acetaminophen (Tylenol / Calpol / Dolo)",
            "purpose": "Gentle pain reliever and fever reducer for arthritis, headache, and body aches.",
            "timing": "Every 4 to 6 hours as needed for pain.",
            "food_rule": "Can be taken safely with or without food.",
            "common_side_effects": "Generally very well tolerated by seniors when taken at normal dosages.",
            "warning": "Do not exceed 3,000 mg (6 regular tablets) in 24 hours to protect your liver. Check cold medicines to avoid double-dosing."
        },
        "amoxicillin": {
            "name": "Amoxicillin (Augmentin / Mox)",
            "purpose": "Antibiotic that treats bacterial infections of the chest, ears, throat, or urinary tract.",
            "timing": "Evenly spaced every 8 or 12 hours as prescribed.",
            "food_rule": "Best taken with food to reduce nausea.",
            "common_side_effects": "Mild diarrhea, nausea, or skin rash.",
            "warning": "Always finish the FULL course of antibiotics even if you start feeling completely better early."
        }
    }
}

def analyze_with_gemini(query: str, api_key: str, image_bytes: Optional[bytes] = None) -> Optional[Dict[str, Any]]:
    """
    Call modern Gemini Vision / Text model using google-genai SDK.
    """
    if not genai:
        print("[Medicine Assistant] google-genai library not installed.")
        return None

    try:
        client = genai.Client(api_key=api_key)
        
        system_instructions = """
You are Dr. Maya, SeniorSync's specialized clinical pharmacist and senior healthcare assistant.
Your goal is to explain handwritten medical prescriptions, medications, dosages, doctor abbreviations, and wellness questions in warm, clear, 5th-grade reading level English for elderly patients.

Always follow these rules:
1. Explain what each medicine does in 1 gentle sentence.
2. Translate doctor shorthand (PO = by mouth, TID = 3 times a day, PRN = as needed, OD = once daily, BD = twice daily, AC = before food, PC = after food, QHS = bedtime).
3. State exact timing: morning, afternoon, or bedtime, and whether to take it WITH FOOD or EMPTY STOMACH.
4. Mention any food/drink interactions (e.g. grapefruit, dairy, alcohol, salt).
5. Give 1 reassuring takeaway.
6. Provide a clear medical safety disclaimer that this is educational advice and to confirm with their doctor or pharmacist.

Output ONLY a valid JSON object with these exact keys:
{
  "message_text": "Detailed, friendly, easy-to-read explanation with emojis and step-by-step guidance.",
  "simplified_summary": "1-2 sentence core takeaway (e.g. 'Take Metformin with meals and Amlovas in the morning. Avoid grapefruit.')",
  "safety_disclaimer": "Clear medical safety reminder.",
  "key_points": ["Point 1 (Timing)", "Point 2 (Food rule)", "Point 3 (Important caution)"]
}
Do not include backticks, markdown code blocks, or extra text. Output raw JSON only.
"""

        contents = []
        if image_bytes and Image:
            try:
                img = Image.open(io.BytesIO(image_bytes))
                contents.append(img)
                contents.append(f"{system_instructions}\n\nPlease read this handwritten/printed prescription image carefully and explain every medicine, dosage, timing, and safety precaution.\nUser Query: {query}")
            except Exception as img_err:
                print(f"[Medicine Assistant] Image load error: {img_err}")
                contents.append(f"{system_instructions}\n\nUser Question: {query}")
        else:
            contents.append(f"{system_instructions}\n\nUser Question: {query}")

        # Try models in order of capability and stability
        models_to_try = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-flash-lite-latest']
        last_error = None

        for model_name in models_to_try:
            for attempt in range(2):
                try:
                    response = client.models.generate_content(
                        model=model_name,
                        contents=contents
                    )
                    
                    if response and response.text:
                        raw_text = response.text.strip()
                        # Clean code fence
                        if raw_text.startswith("```json"):
                            raw_text = raw_text[7:]
                        if raw_text.startswith("```"):
                            raw_text = raw_text[3:]
                        if raw_text.endswith("```"):
                            raw_text = raw_text[:-3]
                        raw_text = raw_text.strip()

                        parsed = json.loads(raw_text)
                        if isinstance(parsed, dict) and "message_text" in parsed:
                            parsed["ai_source"] = f"Gemini ({model_name})"
                            return parsed
                except Exception as e:
                    last_error = e
                    if "503" in str(e) or "quota" in str(e).lower():
                        time.sleep(1)
                        continue
                    break # try next model

        print(f"[Medicine Assistant] Gemini API generation failed: {last_error}")
        return None

    except Exception as e:
        print(f"[Medicine Assistant] Client setup error: {e}")
        return None

def analyze_with_offline_knowledge(query: str, had_invalid_key: bool = False) -> Dict[str, Any]:
    """
    Intelligent senior clinical knowledge base fallback.
    """
    q_lower = query.lower()

    # Check for doctor abbreviations
    abbrev_matches = []
    for abb, meaning in BUILTIN_MEDICINE_KNOWLEDGE["abbreviations"].items():
        # Check whole word match
        words = q_lower.replace(",", " ").replace(".", " ").split()
        if abb in words or f"'{abb}'" in q_lower or f'"{abb}"' in q_lower:
            abbrev_matches.append(f"• **{abb.upper()}**: {meaning}")

    # Check for specific medications
    med_match = None
    for med_key, med_data in BUILTIN_MEDICINE_KNOWLEDGE["medications"].items():
        if med_key in q_lower:
            med_match = med_data
            break

    if med_match:
        msg = f"Here is a simple explanation for **{med_match['name']}**:\n\n"
        msg += f"🎯 **What it does:** {med_match['purpose']}\n\n"
        msg += f"⏰ **When to take it:** {med_match['timing']}\n\n"
        msg += f"🍽️ **Food & drink rules:** {med_match['food_rule']}\n\n"
        msg += f"ℹ️ **Mild sensations to know:** {med_match['common_side_effects']}\n\n"
        msg += f"⚠️ **Important caution:** {med_match['warning']}"

        summary = f"{med_match['name']}: {med_match['timing']}. {med_match['food_rule']}"
        disclaimer = "Always consult your personal doctor or pharmacist before changing any medicine routine."
        key_points = [
            f"Timing: {med_match['timing']}",
            f"Food Rule: {med_match['food_rule']}",
            f"Caution: {med_match['warning']}"
        ]

    elif abbrev_matches:
        msg = "Here is what those prescription abbreviations mean in plain words:\n\n" + "\n".join(abbrev_matches)
        msg += "\n\n💡 *Example:* If your doctor writes 'Amoxicillin 500mg PO TID PC', it means take one 500mg tablet by mouth, 3 times a day, immediately after eating meals."
        summary = "Doctor prescription shorthand translated into plain daily directions."
        disclaimer = "Always verify unclear handwriting with your dispensing pharmacist."
        key_points = [
            "PO = By mouth with a glass of water",
            "TID = 3 times a day (breakfast, lunch, dinner)",
            "PC = Take after food to protect stomach"
        ]

    elif "blood pressure" in q_lower or "hypertension" in q_lower or "bp" in q_lower:
        msg = "Managing blood pressure is essential for senior heart and brain health.\n\n" \
              "❤️ **Daily Self-Care Routine:**\n" \
              "1. **Take morning medicines:** Take blood pressure pills (like Amlodipine or Telmisartan) consistently at the same time each day.\n" \
              "2. **Reduce sodium/salt:** Flavor food with lemon, herbs, or garlic instead of extra table salt.\n" \
              "3. **Stay hydrated:** Drink 5–6 glasses of clean water throughout the day.\n" \
              "4. **Gentle exercise:** A daily 20-minute morning walk promotes flexible blood vessels."
        summary = "Take medicines on schedule, limit salt intake, stay hydrated, and walk daily."
        disclaimer = "Seek urgent medical attention if blood pressure spikes above 180/120 or causes dizziness/chest pain."
        key_points = ["Take pill at same time daily", "Cut added table salt", "Daily gentle walk"]

    elif "sugar" in q_lower or "diabetes" in q_lower or "glucose" in q_lower:
        msg = "Managing diabetic health in seniors is all about gentle, steady blood sugar control.\n\n" \
              "🩸 **Key Medication & Diet Tips:**\n" \
              "1. **Never skip meals:** If you take Metformin or insulin, take them with food so your blood sugar stays stable.\n" \
              "2. **Fiber first:** Eat whole grains, lentils, steamed vegetables, and small portions of low-glycemic fruits (like green apples and berries).\n" \
              "3. **Keep fast sugar handy:** Keep a small box of fruit juice or hard candy nearby in case you feel sudden shakiness or cold sweats (hypoglycemia)."
        summary = "Eat balanced high-fiber meals, never skip meals with diabetic medicines, and take tablets with food."
        disclaimer = "Monitor your fasting blood sugar weekly and share records with your endocrinologist."
        key_points = ["Take diabetes medicine with food", "Avoid sugar spikes", "Keep juice ready for low sugar"]

    elif "joint" in q_lower or "arthritis" in q_lower or "pain" in q_lower or "knee" in q_lower:
        msg = "Joint stiffness and knee discomfort are very common in seniors. Here is gentle relief advice:\n\n" \
              "🦵 **Comfort Measures:**\n" \
              "1. **Warm compresses:** Apply a warm heating pad or moist towel for 15 minutes in the morning.\n" \
              "2. **Safe pain relief:** Plain Paracetamol (500mg) after food is generally safer for senior stomachs than harsh NSAID painkillers like high-dose ibuprofen.\n" \
              "3. **Gentle joint movement:** Gentle ankle circles and seated knee lifts keep joint cartilage lubricated."
        summary = "Use warm compresses, gentle stretches, and consult your doctor before using daily pain relievers."
        disclaimer = "Consult a physician if joint pain is accompanied by redness, fever, or inability to bear weight."
        key_points = ["Warm compress relieves stiffness", "Paracetamol is safer than NSAIDs", "Do not stay immobile too long"]

    else:
        msg = f"Thank you for sharing your health query: '{query}'.\n\n" \
              "SeniorSync specializes in simplifying medical prescriptions, dosage schedules, drug interactions, and doctor abbreviations.\n\n" \
              "💡 **What you can ask me:**\n" \
              "• *'What is Metformin used for?'*\n" \
              "• *'What does PO TID PC mean on my prescription?'*\n" \
              "• *'Can I take aspirin with my blood pressure medicine?'*\n" \
              "• *'When is the best time to take cholesterol medicine?'*"
        summary = "Ask any medicine, prescription shorthand, or dosage timing question."
        disclaimer = "SeniorSync AI provides educational health information and is not a substitute for clinical diagnosis."
        key_points = ["Ask about any medicine name", "Translate doctor abbreviations", "Verify food and timing rules"]

    if had_invalid_key:
        msg = "⚠️ *Notice: The provided Gemini API Key could not be authenticated. Using SeniorSync's verified clinical offline knowledge base below:*\n\n" + msg

    return {
        "message_text": msg,
        "simplified_summary": summary,
        "safety_disclaimer": disclaimer,
        "key_points": key_points,
        "ai_source": "SeniorSync Clinical Knowledge Base (Offline)"
    }

def understand_medicine_or_prescription(query: str, api_key: str = "", image_bytes: Optional[bytes] = None) -> Dict[str, Any]:
    """
    Main entrypoint:
    Tries Gemini AI if API key is provided; seamlessly falls back to Senior Clinical Knowledge Base.
    """
    cleaned_key = get_gemini_api_key(api_key)

    if cleaned_key:
        result = analyze_with_gemini(query=query, api_key=cleaned_key, image_bytes=image_bytes)
        if result:
            return result
        # If API key failed (e.g. invalid key or network issue), use offline fallback with notice
        return analyze_with_offline_knowledge(query, had_invalid_key=True)

    # No API key provided: use offline knowledge base
    return analyze_with_offline_knowledge(query, had_invalid_key=False)

if __name__ == "__main__":
    import sys
    print("=" * 60)
    print("SeniorSync Medicine & Prescription Understanding Assistant")
    print("=" * 60)

    test_query = "What does Amlovas 5mg PO OD mean and when should I take it?"
    if len(sys.argv) > 1:
        test_query = " ".join(sys.argv[1:])

    key = os.environ.get("GEMINI_API_KEY", "")
    print(f"\nAnalyzing Query: '{test_query}'")
    print(f"API Key: {'Configured' if key else 'Not provided (Using Built-in Clinical Knowledge)'}\n")

    res = understand_medicine_or_prescription(test_query, api_key=key)
    print("--- RESPONSE ---")
    print(res["message_text"])
    print("\n--- SUMMARY ---")
    print(res["simplified_summary"])
    print("\n--- DISCLAIMER ---")
    print(res["safety_disclaimer"])
    print("\n--- SOURCE ---")
    print(res.get("ai_source"))
    print("=" * 60)
