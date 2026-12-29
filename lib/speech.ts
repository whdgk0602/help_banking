// 소리는 보조 수단이다. 지원하지 않거나 실패해도 화면만으로 쓸 수 있어야 하므로 오류는 넘긴다.

export function stopSpeaking() {
  try {
    window.speechSynthesis.cancel();
  } catch {}
}

export function speak(text: string) {
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ko-KR";
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  } catch {}
}
