from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Optional
import uvicorn
import re
from collections import Counter

app = FastAPI(title="ATS Score API")

class ScoreRequest(BaseModel):
    resume_text: str
    job_description: str

class ScoreResponse(BaseModel):
    ats_score: Optional[float] = None
    matched_keywords: List[str] = []
    missing_keywords: List[str] = []
    word_count: int = 0

def extract_keywords(text: str) -> set:
    """텍스트에서 키워드 추출"""
    # 단어 추출 (영문)
    words = re.findall(r'\b[a-zA-Z]{3,}\b', text.lower())

    # 불용어 제거
    stopwords = {
        'the', 'and', 'for', 'with', 'are', 'was', 'has', 'have', 'been',
        'this', 'that', 'from', 'they', 'their', 'will', 'would', 'could',
        'should', 'what', 'when', 'where', 'who', 'which', 'also', 'more',
        'some', 'into', 'over', 'such', 'only', 'own', 'than', 'very',
        'can', 'may', 'his', 'her', 'its', 'our', 'all', 'any', 'each',
        'both', 'few', 'most', 'other', 'some', 'them', 'then', 'these',
        'work', 'year', 'your', 'able', 'new', 'now', 'see', 'use', 'get',
        'make', 'just', 'know', 'take', 'come', 'made', 'like', 'time',
        'no', 'so', 'if', 'or', 'but', 'not', 'be', 'is', 'was', 'are'
    }

    return set(word for word in words if word not in stopwords)

def calculate_score(resume_keywords: set, jd_keywords: set) -> float:
    """ATS 점수 계산"""
    if not jd_keywords:
        return 0.0

    matched = resume_keywords & jd_keywords
    score = (len(matched) / len(jd_keywords)) * 100

    # 최대 100점
    return min(score, 100.0)

@app.get("/health")
async def health_check():
    """헬스 체크"""
    return {"status": "healthy", "service": "ats-api"}

@app.post("/api/v1/score", response_model=ScoreResponse)
async def score_resume(request: ScoreRequest):
    """이력서와 채용공고의 매칭 점수 계산"""
    try:
        # 키워드 추출
        resume_keywords = extract_keywords(request.resume_text)
        jd_keywords = extract_keywords(request.job_description)

        # 단어 수 계산
        word_count = len(request.resume_text.split())

        # 매칭/미매칭 키워드
        matched = list(resume_keywords & jd_keywords)
        missing = list(jd_keywords - resume_keywords)

        # 점수 계산
        ats_score = calculate_score(resume_keywords, jd_keywords)

        return ScoreResponse(
            ats_score=round(ats_score, 2),
            matched_keywords=matched[:20],  # 최대 20개
            missing_keywords=missing[:20],
            word_count=word_count
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8003)
