// 회사 정보(푸터 등 모든 화면이 여기 한 곳을 쓴다). 이름·연락처를 바꿀 때는 이 파일만 고치면 된다.
// whatsapp: 국가번호 포함 숫자만(+82 10-7714-0910 → 821077140910). 링크·QR 은 모두 https://wa.me/<번호> 이며, QR 이미지(assets/img/whatsapp-qr.svg)는 같은 주소를 담고 있다(테스트가 일치를 검사).
export const COMPANY = { name: 'ppippi-company', service: 'ppippi', whatsapp: '821077140910', whatsappLabel: '+82 10-7714-0910' };
export const WHATSAPP_URL = `https://wa.me/${COMPANY.whatsapp}`;
