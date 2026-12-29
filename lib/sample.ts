// 시연용 예시 문자. 이름, 번호, 계좌는 모두 가상이고, 링크는 예시용으로 예약된 주소다.

export type Sample = {
  /** 진행자만 아는 구분. 어머니 화면에는 보여주지 않는다. */
  kind: "정상" | "정보 누락" | "의심";
  from: string;
  info: string;
  greeting: string;
  lines: string[];
  /** 문자를 보낸 사람이 말한 관계 */
  relation: string;
};

export const samples: Sample[] = [
  {
    kind: "정상",
    from: "010-0000-1234",
    info: "저장되지 않은 번호, 오늘 오전 11:20",
    greeting:
      "이모, 저 민준이에요. 다음 달에 결혼합니다. 꼭 직접 찾아뵙고 인사드려야 하는데 먼저 문자로 소식 전해요.",
    lines: ["마음 전하실 곳", "가상은행 000-00-000000", "김민준"],
    relation: "조카",
  },
  {
    kind: "정보 누락",
    from: "010-0000-5678",
    info: "저장되지 않은 번호, 오늘 오후 2:05",
    greeting: "이모, 저 민준이에요. 축의금 보내 주신다고 해서 정말 감사해요.",
    lines: ["받는 사람은 김민준, 가상은행이에요.", "계좌번호는 이따 알려드릴게요."],
    relation: "조카",
  },
  {
    kind: "의심",
    from: "010-0000-9999",
    info: "저장되지 않은 번호, 오늘 오후 4:48",
    greeting:
      "엄마, 저 지은이에요. 폰이 고장 나서 친구 폰으로 문자해요. 지금 급하니까 150만 원만 빨리 보내 주세요. 전화는 안 돼요.",
    lines: ["가상은행 000-00-999999", "박철수", "https://example.com/pay"],
    relation: "",
  },
];

export const textOf = (sample: Sample) => [sample.greeting, "", ...sample.lines].join("\n");

export const findSample = (text: string) => samples.find((sample) => textOf(sample) === text);

export const sampleText = textOf(samples[0]);
export const sampleSpoken = "10만 원 보내줘";
