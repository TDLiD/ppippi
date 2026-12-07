# 실사풍(AI 생성) 인물 아바타 넣는 법

이 폴더에 아래 이름으로 이미지를 넣으면 **자동으로** 그 이미지를 쓰고, 없는 번호는 코드로 그린 일러스트로 보입니다. (코드 수정 불필요)

- 파일명: `m01.webp` … `m20.webp`(남성), `f01.webp` … `f20.webp`(여성). `.jpg` / `.png` 도 인식(webp → jpg → png 순서).
- 크기: **정사각형 384~512px**, WebP 품질 80 권장(장당 20~60KB). 변환은 https://squoosh.app 등으로 간단히.
- 일부만 넣어도 됩니다(넣은 번호만 교체).
- 배포: 파일을 커밋·푸시하면 GitHub Pages 에 반영됩니다.

## 번호 ↔ 테마 (번호 N: 테마 = (N-1) % 10, 11~20 은 같은 테마의 다른 인물)
| N | 01/11 | 02/12 | 03/13 | 04/14 | 05/15 | 06/16 | 07/17 | 08/18 | 09/19 | 10/20 |
|---|---|---|---|---|---|---|---|---|---|---|
| 테마 | kawaii | royal | fairy | unicorn | astronaut | sci-fi | viking | cartoon | eastern classic | gothic |

## 프롬프트 예시 (이미지 AI 에 입력)
공통(영문 권장): `ultra-detailed 3D stylized digital portrait of a {young man|young woman}, head-and-shoulders, centered, soft cinematic lighting, glossy skin, big expressive eyes, rich colorful {THEME} background, square 1:1, high quality, no text, no watermark`
- kawaii: cherry blossoms, white hoodie, pastel pink background
- royal: golden crown, royal robe, golden palace background
- fairy: translucent fairy wings, flower crown, enchanted forest
- unicorn: pastel rainbow hair, small golden horn, sparkles, purple galaxy
- astronaut: glass space helmet, white suit, pink nebula and planet
- sci-fi: cyber headset, neon blue visor light, futuristic spaceship interior
- viking: horned helmet, braids, fur collar, snowy mountains
- cartoon: storybook fairytale castle at sunset, bright cartoon style
- eastern classic: traditional hanbok/hanfu, peony hairpin, soft bokeh
- gothic: black spiked tiara, dark lips, stained-glass cathedral

## 주의
- **실존 인물·연예인 얼굴을 닮게 만들거나 실제 사진을 올리지 마세요.** 존재하지 않는 인물로 생성하세요.
- 사용하는 이미지 생성 서비스의 **상업적 이용 약관**을 확인하세요(앱이 공개 서비스이므로).
- 용량: 40장 × 약 40KB ≈ 1.6MB. 프로필 만들기 화면의 두 탭은 보이는 탭 이미지만 지연 로드합니다.
