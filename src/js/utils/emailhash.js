// 이메일 중복 확인용 색인 키: 소문자 이메일의 SHA-256(hex). 원문 이메일은 색인에 저장하지 않는다.
export async function emailHash(email) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(email).trim().toLowerCase()));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
