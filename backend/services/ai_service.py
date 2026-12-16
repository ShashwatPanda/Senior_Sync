class AIService:
    """
    Senior Sync AI Health Assistant Engine.
    Provides plain-language explanations of medical symptoms, general self-care advice,
    and automatic medical disclaimers.
    """

    KNOWLEDGE_BASE = {
        "blood pressure": {
            "response": "High blood pressure (hypertension) means your heart is working harder to pump blood through your body. Standard self-care includes reducing salt intake, gentle daily walking, staying hydrated, and taking your prescribed blood pressure medication regularly.",
            "summary": "Reduce salt, walk daily, and take prescribed medicines regularly.",
            "warning": "If you experience severe chest pain, shortness of breath, or sudden dizziness, seek emergency medical care immediately."
        },
        "diabetes": {
            "response": "Managing diabetes involves maintaining steady blood sugar levels. Eating balanced meals rich in fiber, avoiding sugary snacks, staying active, and taking your insulin or oral tablets after meals are effective ways to stay healthy.",
            "summary": "Eat balanced fiber-rich meals, avoid sugar, and take medication on time.",
            "warning": "If you feel faint, shaky, or confused (signs of low blood sugar), consume a fast-acting sugar source like fruit juice immediately."
        },
        "joint pain": {
            "response": "Joint stiffness and arthritis pain are common. Gentle warm compresses, mild stretching exercises, warm water baths, and avoiding prolonged immobility can help soothe knee and hip joint discomfort.",
            "summary": "Use warm compresses, gentle stretches, and avoid sitting in one spot too long.",
            "warning": "Consult your doctor if joint pain is accompanied by high fever or severe red swelling."
        },
        "headache": {
            "response": "Headaches in seniors can stem from eye strain, dehydration, stress, or blood pressure changes. Rest in a quiet room, drink a glass of warm water, and gently massage your temples.",
            "summary": "Rest in a quiet dark room and drink plenty of water.",
            "warning": "Sudden severe headache ('thunderclap') or headache accompanied by weakness on one side of the body requires immediate emergency help."
        }
    }

    @classmethod
    def generate_health_response(cls, user_message: str) -> dict:
        msg_lower = user_message.lower()
        
        for key, item in cls.KNOWLEDGE_BASE.items():
            if key in msg_lower:
                return {
                    "message_text": item["response"],
                    "simplified_summary": f"Key Advice: {item['summary']}",
                    "safety_disclaimer": item["warning"]
                }
        
        # General friendly fallback
        return {
            "message_text": f"Thank you for sharing your concern: '{user_message}'. For general wellness, ensure you drink enough water, get rest, and take prescribed medications on time. Please describe your symptoms clearly so I can assist you better.",
            "simplified_summary": "Key Advice: Rest well, stay hydrated, and consult your physician for personalized medical diagnosis.",
            "safety_disclaimer": "Senior Sync AI Assistant provides general health information only and is NOT a substitute for professional medical advice, diagnosis, or treatment."
        }
