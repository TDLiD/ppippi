// 사진 아바타 처리 — 검증(순수, 단위 테스트 대상) + 브라우저에서 정사각형 크롭·축소·JPEG 재인코딩.
// 원본은 서버로 보내지 않는다. 192×192 JPEG(보통 8~20KB)만 photos/{uid} 에 저장한다. 재인코딩으로 EXIF(촬영 위치 등)도 제거된다.
import { PHOTO } from '../config/constants.js';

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
