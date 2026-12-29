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

## 테스트

```
npm test          # 규칙 테스트
npm run test:db   # 진짜 Supabase로 저장소 테스트 (.env.local 필요)
```

상태 전이 규칙은 `lib/requests/rules.ts`에, 기획과 절대 규칙은 `CLAUDE.md`에 있습니다.
