// 사진 아바타 처리 — 검증(순수, 단위 테스트 대상) + 브라우저에서 정사각형 크롭·축소·JPEG 재인코딩.
// 원본은 서버로 보내지 않는다. 192×192 JPEG(보통 8~20KB)만 photos/{uid} 에 저장한다. 재인코딩으로 EXIF(촬영 위치 등)도 제거된다.
import { PHOTO, CHAT_IMG } from '../config/constants.js';

/** 반환: '' = 통과, 아니면 오류 코드 ('type' | 'size' | 'empty') */
export function checkPhotoFile(f) {
  if (!f || !f.size) return 'empty';
  if (!PHOTO.TYPES.includes(f.type)) return 'type';
  if (f.size > PHOTO.MAX_BYTES) return 'size';
  return '';
}

export function isPhotoUri(s) {
  return typeof s === 'string' && s.length <= PHOTO.MAX_CHARS && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
}

/** File → data:image/jpeg URI (PHOTO.PX 정사각형). 실패 시 예외 */
export async function resizePhoto(file) {
  const bmp = await createImageBitmap(file); // 기본적으로 EXIF 회전을 반영
  const side = Math.min(bmp.width, bmp.height);
  const sx = (bmp.width - side) / 2, sy = (bmp.height - side) / 2;
  const c = document.createElement('canvas');
  c.width = c.height = PHOTO.PX;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // 투명 PNG 배경
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, sx, sy, side, side, 0, 0, PHOTO.PX, PHOTO.PX);
  bmp.close?.();
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    const uri = c.toDataURL('image/jpeg', q);
    if (uri.length <= PHOTO.MAX_CHARS) return uri;
  }
  throw new Error('photo too large');
}

/** v6.12.8: 채팅용 이미지 — 비율 유지, 긴 변 480px 이하, JPEG 로 다시 인코딩(EXIF·촬영 위치 제거). 6만 자 이하가 될 때까지 화질을 낮춘다 */
export async function resizeChatImage(file) {
  if (!file || !/^image\//.test(file.type || '') || file.size > CHAT_IMG.MAX_INPUT_BYTES) throw new Error('bad image');
  const bmp = await createImageBitmap(file);
  let k = Math.min(1, CHAT_IMG.MAX_PX / Math.max(bmp.width, bmp.height));
  for (let round = 0; round < 3; round += 1) {
    const w = Math.max(1, Math.round(bmp.width * k)); const hh = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, hh);
    for (const q of [0.78, 0.65, 0.5, 0.4]) { const uri = c.toDataURL('image/jpeg', q); if (uri.length <= CHAT_IMG.MAX_CHARS) { bmp.close?.(); return uri; } }
    k *= 0.75;
  }
  bmp.close?.(); throw new Error('image too large');
}
export const isChatImgUri = (s) => typeof s === 'string' && s.length <= CHAT_IMG.RULE_MAX && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
