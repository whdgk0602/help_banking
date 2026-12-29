// 예시 문자. 이름, 번호, 계좌는 모두 가상이다.

export const message = {
  from: "010-0000-1234",
  info: "저장되지 않은 번호, 오늘 오전 11:20",
  greeting:
    "이모, 저 민준이에요. 다음 달에 결혼합니다. 꼭 직접 찾아뵙고 인사드려야 하는데 먼저 문자로 소식 전해요.",
  accountLines: ["마음 전하실 곳", "가상은행 000-00-000000", "김민준"],
};

export const sampleText = [message.greeting, "", ...message.accountLines].join("\n");

export const sampleSpoken = "10만 원 보내줘";
