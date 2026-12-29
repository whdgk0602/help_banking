// 예시 문자. 이름, 번호, 계좌는 모두 가상이다.

export const message = {
  from: "010-0000-1234",
  info: "저장되지 않은 번호, 오늘 오전 11:20",
  greeting:
    "이모, 저 민준이에요. 다음 달에 결혼합니다. 꼭 직접 찾아뵙고 인사드려야 하는데 먼저 문자로 소식 전해요.",
  accountLines: ["마음 전하실 곳", "가상은행 000-00-000000", "김민준"],
};

export const sampleText = [message.greeting, "", ...message.accountLines].join("\n");

/** 문자와 말을 정리한 결과. 5단계에서 AI가 정리한 값으로 바뀐다. */
export const sampleRequest = {
  originalText: sampleText,
  spokenText: "10만 원 보내줘",
  recipient: "김민준",
  bank: "가상은행",
  account: "000-00-000000",
  amount: 100000,
};

/** 확인이 필요한 점. 지금은 예시 문자만 알아보고, 5단계에서 규칙으로 판단한다. */
export const concernsFor = (originalText: string) =>
  originalText === sampleText ? ["저장되지 않은 번호에서 온 문자예요."] : [];
