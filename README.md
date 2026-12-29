# 부탁 뱅킹 (가칭)

어르신이 말로 부탁한 송금을 떨어져 사는 자녀가 확인하고 준비하면, 어르신이 승인해 끝내는 서비스의 공모전용 데모입니다.

**연습용입니다. 실제 송금은 하지 않으며, 이름과 계좌는 모두 가상입니다.**

- 어머니 화면: `/`
- 딸 화면: `/daughter`

## 실행

```
npm install
npm run phone
```

같은 와이파이의 폰에서 `http://<PC 주소>:3000`을 엽니다.

## 저장소 (Supabase)

1. Supabase의 SQL Editor에서 `supabase/schema.sql`을 실행합니다.
2. `.env.example`을 `.env.local`로 복사하고 값을 넣습니다. `.env.local`은 커밋하지 않습니다.

값을 비워 두면 서버 메모리에 저장하고, 서버를 끄면 사라집니다.

## 문자 정리 (Gemini, 선택)

받는 사람, 계좌, 금액은 먼저 `lib/extract/rules.ts`의 규칙으로 찾고, 못 찾은 칸만 Gemini 무료 등급에 묻습니다.
AI의 답은 문자에 실제로 적힌 글자일 때만 쓰고, 확인이 필요한 점은 AI가 아니라 규칙으로 판단합니다.

- `GEMINI_API_KEY`를 `.env.local`과 Vercel 환경 변수에 넣습니다. 비워 두면 규칙으로만 정리합니다.
- 무료 등급에 보낸 글은 Google이 제품 개선에 쓰고 사람이 읽을 수 있으므로, 진짜 개인정보를 넣지 않습니다.
- 모델을 바꾸려면 `GEMINI_MODEL`을 넣습니다.

## 테스트

```
npm test          # 규칙 테스트
npm run test:db   # 진짜 Supabase로 저장소 테스트 (.env.local 필요)
```

상태 전이 규칙은 `lib/requests/rules.ts`에, 기획과 절대 규칙은 `CLAUDE.md`에 있습니다.
