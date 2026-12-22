// 정책 문서 3종(개인정보 처리방침 · 이용약관 · 위치정보 이용약관) — ko / en / id. ja·zh 는 en 으로 대체 표시.
// ⚠ 초안입니다. 서비스를 공개하기 전에 한국·인도네시아 법률 전문가의 검토를 받아야 합니다.
import { COMPANY } from './company.js';

export const LEGAL_UPDATED = '2026-12-22';
export const LEGAL_DOCS = ['privacy', 'terms', 'location'];
const C = COMPANY.name;
const WA = COMPANY.whatsappLabel;

const ko = {
  privacy: { title: '개인정보 처리방침', sections: [
    ['1. 수집하는 정보', ['가입·프로필: 아이디, 이메일(이메일 가입 시), 별명, 이모지/사진, 관심사, 사용 언어, 국가, 한 줄 소개, 연령대·성별(선택).', '위치: 지도·근처 찾기를 위해 위치 칸(약 1.2km×0.6km 격자 단위의 대략 위치)만 저장합니다. 정확한 좌표는 서버에 저장하지 않습니다.', '활동: 인사, 친구 요청, 대화 메시지, 신고·차단 기록, 안부·안전 약속 설정.', '선택 정보: 휴대폰 인증을 하면 인증 완료 여부만 표시하며, 번호 자체는 인증 제공자를 통해서만 처리됩니다.', '기기 정보: 서비스 안정화를 위한 최소한의 접속 정보.', '방문 기록: 로그인하지 않아도 서비스 통계를 위해 대략적인 국가·지역(시·도), 열어 본 화면, 기기 종류, 언어와 무작위 방문 ID 를 저장합니다. IP 주소 원문과 계정 정보는 저장하지 않으며, 브라우저의 "추적 안 함" 설정을 켜면 기록하지 않습니다.']],
    ['2. 이용 목적', ['근처 사람 찾기와 추천, 대화·친구 기능 제공, 부정 이용 방지와 안전 관리(신고·차단·제한), 서비스 개선.']],
    ['3. 보관 기간', ['위치: 15분 이상 갱신되지 않은 위치는 목록에 표시되지 않으며, "내 위치 숨기기"를 켜거나 로그아웃·데이터 삭제 시 즉시 삭제합니다.', '프로필·대화: 회원 탈퇴(내 데이터 삭제) 시 삭제합니다. 대화 상대가 이미 받은 메시지는 상대 기기에 남을 수 있습니다.', '신고·차단 기록: 안전과 분쟁 대응을 위해 필요한 기간 보관합니다.', '법령에서 보관을 요구하는 정보는 그 기간 동안 보관합니다.', '방문 기록: 최대 90일 보관 후 삭제합니다.']],
    ['4. 제3자 제공과 처리 위탁', ['법령에 따른 요청이 있는 경우를 제외하고 동의 없이 개인정보를 제3자에게 제공하지 않습니다.', '서비스 운영을 위해 Google Firebase(인증·데이터베이스·저장소)를 사용합니다. 서버는 싱가포르(asia-southeast1) 등 해외에 있을 수 있습니다.']],
    ['5. 이용자의 권리', ['회원 탈퇴 및 데이터 삭제 방법: ppippi 앱에 로그인 → 하단 "내 정보" → "설정" 탭 맨 아래 "회원 탈퇴(내 데이터 삭제)"를 누르고 본인 확인(비밀번호 입력 또는 Google·Facebook 재로그인)을 마치면 프로필, 위치, 친구·대화 기록, 사진과 로그인 계정이 즉시 삭제됩니다. 게스트는 확인 절차 없이 삭제됩니다.', 'Facebook·Google 로 가입한 경우 각 서비스 설정에서 ppippi 연결을 따로 해제할 수 있습니다. 앱에 접속할 수 없을 때는 WhatsApp 으로 삭제를 요청할 수 있습니다.', '위치 공유는 "내 위치 숨기기"로 즉시 끌 수 있고, 기기 설정에서 위치 권한을 철회할 수 있습니다(동의 철회).', `열람·정정·삭제 요청: WhatsApp ${WA} 로 문의해 주세요.`]],
    ['6. 아동', ['만 18세 미만은 가입할 수 없습니다. 가입 시 만 18세 이상임을 확인합니다.']],
    ['7. 문의', [`${C} · WhatsApp ${WA}`]],
  ] },
  terms: { title: '이용약관', sections: [
    ['1. 목적', [`이 약관은 ${C}가 제공하는 ppippi 서비스(위치 기반 친구 만들기)의 이용 조건을 정합니다.`]],
    ['2. 이용 자격', ['만 18세 이상, 본인의 정보로 가입한 분이 이용할 수 있습니다. 한 사람이 여러 계정을 만들어 악용할 수 없습니다.']],
    ['3. 금지 행위', ['돈·선물·투자·송금·인증번호·계좌/카드 정보를 요구하는 행위(사기)', '성적 요구, 괴롭힘, 협박, 혐오 표현, 타인 사칭', '허위 정보, 광고·스팸, 외부 링크로의 무분별한 유도', '불법 정보 공유, 서비스 방해, 자동화된 접속']],
    ['4. 안전 수칙', ['처음 만나는 사람에게 돈이나 개인정보를 보내지 마세요.', '처음 만날 때는 사람이 많은 공개된 장소에서, 가족이나 친구에게 알리고 만나세요.', '불편한 사람은 언제든 차단·신고할 수 있습니다.']],
    ['5. 이용 제한', ['위반 시 경고, 기능 제한, 계정 정지·삭제를 할 수 있습니다. 신규 계정은 가입 후 24시간 동안 인사 횟수와 연락처·링크 전송이 제한됩니다.']],
    ['6. 책임의 한계', ['이용자 간 만남과 대화는 이용자 책임이며, 회사는 이용자의 행동이나 정보의 정확성을 보증하지 않습니다. 서비스는 점검·장애로 중단될 수 있습니다.']],
    ['7. 변경과 문의', [`약관을 바꾸면 앱에서 알립니다. 문의: WhatsApp ${WA}`]],
  ] },
  location: { title: '위치정보 이용약관', sections: [
    ['1. 수집·이용 목적', ['가까운 사람 찾기, 지도 표시, 근처 모임 추천을 위해 이용자의 대략적인 위치를 이용합니다.']],
    ['2. 수집 방식과 범위', ['기기의 위치 권한을 허용하면 앱이 위치를 읽고, 약 1.2km×0.6km 격자 단위로 낮춘 값만 서버에 올립니다. 도시·지역을 직접 선택하면 그 지역의 대략적인 중심점을 사용합니다.', '다른 이용자에게는 정확한 위치가 아니라 거리(대략)만 보입니다.']],
    ['3. 보관과 삭제', ['15분 이상 갱신되지 않으면 목록에서 제외됩니다. "내 위치 숨기기"를 켜면 서버의 위치를 삭제하고, 로그아웃·데이터 삭제 시에도 삭제합니다.']],
    ['4. 동의 철회', ['기기 설정에서 위치 권한을 끄거나 앱의 "내 위치 숨기기"를 켜면 동의를 철회한 것과 같습니다. 철회해도 도시 선택, 국가별 보기 등 위치 없이 쓰는 기능은 이용할 수 있습니다.']],
    ['5. 안전 관련 위치 공유', ['안전 약속·SOS·친구와 위치 공유는 이용자가 직접 선택한 상대에게만 전달되며, 언제든 중단할 수 있습니다.']],
    ['6. 문의', [`WhatsApp ${WA}`]],
  ] },
};

const en = {
  privacy: { title: 'Privacy Policy', sections: [
    ['1. Information we collect', ['Account & profile: ID, email (email sign-up), nickname, emoji/photo, interests, languages, country, short bio, optional age range and gender.', 'Location: for nearby search and the map we store only a coarse grid cell (about 1.2 km × 0.6 km). Your exact coordinates are not stored on our server.', 'Activity: greetings, friend requests, chat messages, reports and blocks, check-in and safety-plan settings.', 'Optional: if you verify your phone, we show only that you are verified; the number itself is handled by the verification provider.', 'Device: minimal connection data to keep the service stable.', 'Visit log: even if you are not logged in, we store approximate country and region (state/province), the screen opened, device type, language and a random visit ID for service statistics. We do not store your raw IP address or account data, and we do not record anything if your browser sends Do Not Track.']],
    ['2. How we use it', ['To find and recommend people nearby, provide chat and friends, prevent abuse and keep people safe (reports, blocks, limits), and improve the service.']],
    ['3. Retention', ['Location: entries not refreshed for 15 minutes are not shown, and are deleted when you turn on "Hide my location", sign out or delete your data.', 'Profile & chats: deleted when you delete your account data. Messages already received may remain on the other person\'s device.', 'Reports and blocks: kept as long as needed for safety and disputes.', 'Anything the law requires us to keep is kept for that period.', 'Visit log: deleted after 90 days at most.']],
    ['4. Sharing and processors', ['We do not give personal data to third parties without consent, except when required by law.', 'We use Google Firebase (authentication, database, storage). Servers may be located overseas, e.g. Singapore (asia-southeast1).']],
    ['5. Your rights', ['How to delete your account and data: sign in to ppippi → "My info" at the bottom → "Settings" tab → "Delete account (delete my data)" at the bottom, then confirm it is you (enter your password, or sign in again with Google/Facebook). Your profile, location, friends and chats, photos and login account are deleted immediately. Guests are deleted without the confirmation step.', 'If you signed up with Facebook or Google, you can also remove the ppippi connection in that service\'s settings. If you cannot open the app, you can request deletion via WhatsApp.', 'Stop sharing location instantly with "Hide my location", or revoke the permission in your device settings (withdraw consent).', `Access, correction or deletion requests: WhatsApp ${WA}.`]],
    ['6. Children', ['You must be at least 18 to use ppippi. We ask you to confirm this when you sign up.']],
    ['7. Contact', [`${C} · WhatsApp ${WA}`]],
  ] },
  terms: { title: 'Terms of Service', sections: [
    ['1. Purpose', [`These terms govern the ppippi service (location-based friend-making) provided by ${C}.`]],
    ['2. Eligibility', ['You must be at least 18 and sign up with your own information. Creating multiple accounts to abuse the service is not allowed.']],
    ['3. Prohibited conduct', ['Asking for money, gifts, investments, transfers, verification codes or bank/card details (scams)', 'Sexual demands, harassment, threats, hate speech, impersonation', 'False information, advertising/spam, pushing people to outside links', 'Sharing illegal content, disrupting the service, automated access']],
    ['4. Safety tips', ['Never send money or personal information to someone you just met.', 'Meet first in a busy public place and tell family or a friend.', 'You can block or report anyone at any time.']],
    ['5. Restrictions', ['We may warn, limit features, suspend or delete accounts that break these rules. For the first 24 hours, new accounts have limits on greetings and cannot send contact details or links.']],
    ['6. Limitation of liability', ['Meetings and conversations between users are the users\' own responsibility. We do not guarantee users\' behavior or the accuracy of their information, and the service may be interrupted for maintenance or faults.']],
    ['7. Changes and contact', [`We will announce changes in the app. Contact: WhatsApp ${WA}`]],
  ] },
  location: { title: 'Location Information Terms', sections: [
    ['1. Purpose', ['We use your approximate location to find nearby people, show the map and suggest nearby meetups.']],
    ['2. What is collected', ['If you allow location permission, the app reads your position and uploads only a coarse grid cell (about 1.2 km × 0.6 km). If you pick a city/area yourself, its approximate centre is used.', 'Other users see only an approximate distance, never your exact position.']],
    ['3. Retention and deletion', ['Entries not refreshed for 15 minutes drop off the list. Turning on "Hide my location" deletes it from our server; signing out or deleting your data does too.']],
    ['4. Withdrawing consent', ['Turn off location permission in your device settings or switch on "Hide my location" in the app. Features that need no location (picking a city, browsing by country) keep working.']],
    ['5. Safety sharing', ['Safety plans, SOS and sharing location with friends go only to the people you choose, and you can stop at any time.']],
    ['6. Contact', [`WhatsApp ${WA}`]],
  ] },
};

const id = {
  privacy: { title: 'Kebijakan Privasi', sections: [
    ['1. Informasi yang kami kumpulkan', ['Akun & profil: ID, email (pendaftaran email), nama panggilan, emoji/foto, minat, bahasa, negara, bio singkat, rentang usia dan jenis kelamin (opsional).', 'Lokasi: untuk pencarian terdekat dan peta, kami hanya menyimpan sel kisi kasar (sekitar 1,2 km × 0,6 km). Koordinat tepat Anda tidak disimpan di server.', 'Aktivitas: sapaan, permintaan teman, pesan obrolan, laporan dan pemblokiran, pengaturan cek keselamatan.', 'Opsional: jika Anda memverifikasi ponsel, hanya status terverifikasi yang ditampilkan; nomornya ditangani oleh penyedia verifikasi.', 'Perangkat: data koneksi minimal agar layanan stabil.', 'Catatan kunjungan: meski belum masuk, kami menyimpan perkiraan negara dan wilayah (provinsi), layar yang dibuka, jenis perangkat, bahasa, dan ID kunjungan acak untuk statistik layanan. Alamat IP asli dan data akun tidak disimpan, dan tidak ada yang dicatat jika browser Anda mengirim Do Not Track.']],
    ['2. Tujuan penggunaan', ['Mencari dan merekomendasikan orang terdekat, menyediakan obrolan dan teman, mencegah penyalahgunaan dan menjaga keamanan (laporan, blokir, pembatasan), serta meningkatkan layanan.']],
    ['3. Masa penyimpanan', ['Lokasi: data yang tidak diperbarui selama 15 menit tidak ditampilkan, dan dihapus saat Anda mengaktifkan "Sembunyikan lokasi saya", keluar, atau menghapus data.', 'Profil & obrolan: dihapus saat Anda menghapus data akun. Pesan yang sudah diterima dapat tetap ada di perangkat lawan bicara.', 'Laporan dan blokir: disimpan selama diperlukan untuk keamanan dan penyelesaian sengketa.', 'Data yang wajib disimpan menurut hukum disimpan selama jangka waktu tersebut.', 'Catatan kunjungan: dihapus paling lama setelah 90 hari.']],
    ['4. Pembagian dan pemroses data', ['Kami tidak memberikan data pribadi kepada pihak ketiga tanpa persetujuan, kecuali diwajibkan hukum.', 'Kami memakai Google Firebase (autentikasi, basis data, penyimpanan). Server dapat berada di luar negeri, misalnya Singapura (asia-southeast1).']],
    ['5. Hak Anda', ['Cara menghapus akun dan data: masuk ke ppippi → "Info saya" di bawah → tab "Pengaturan" → "Hapus akun (hapus data saya)" di bagian bawah, lalu konfirmasi bahwa ini Anda (masukkan kata sandi, atau masuk ulang dengan Google/Facebook). Profil, lokasi, teman dan obrolan, foto, serta akun login dihapus seketika. Tamu dihapus tanpa langkah konfirmasi.', 'Jika mendaftar dengan Facebook atau Google, Anda juga dapat memutus koneksi ppippi di pengaturan layanan tersebut. Jika tidak bisa membuka aplikasi, Anda dapat meminta penghapusan lewat WhatsApp.', 'Hentikan berbagi lokasi seketika dengan "Sembunyikan lokasi saya", atau cabut izin di pengaturan perangkat (penarikan persetujuan).', `Permintaan akses, koreksi atau penghapusan: WhatsApp ${WA}.`]],
    ['6. Anak-anak', ['Anda harus berusia minimal 18 tahun untuk memakai ppippi. Kami meminta konfirmasi ini saat pendaftaran.']],
    ['7. Kontak', [`${C} · WhatsApp ${WA}`]],
  ] },
  terms: { title: 'Syarat Layanan', sections: [
    ['1. Tujuan', [`Syarat ini mengatur layanan ppippi (pertemanan berbasis lokasi) yang disediakan oleh ${C}.`]],
    ['2. Kelayakan', ['Anda harus berusia minimal 18 tahun dan mendaftar dengan data sendiri. Membuat banyak akun untuk menyalahgunakan layanan dilarang.']],
    ['3. Perilaku terlarang', ['Meminta uang, hadiah, investasi, transfer, kode verifikasi, atau data rekening/kartu (penipuan)', 'Permintaan seksual, pelecehan, ancaman, ujaran kebencian, menyamar sebagai orang lain', 'Informasi palsu, iklan/spam, mengarahkan orang ke tautan luar', 'Membagikan konten ilegal, mengganggu layanan, akses otomatis']],
    ['4. Tips keselamatan', ['Jangan kirim uang atau data pribadi kepada orang yang baru dikenal.', 'Bertemu pertama kali di tempat umum yang ramai dan beri tahu keluarga atau teman.', 'Anda dapat memblokir atau melaporkan siapa pun kapan saja.']],
    ['5. Pembatasan', ['Pelanggaran dapat berujung pada peringatan, pembatasan fitur, penangguhan atau penghapusan akun. Selama 24 jam pertama, akun baru dibatasi jumlah sapaannya dan tidak dapat mengirim kontak atau tautan.']],
    ['6. Batasan tanggung jawab', ['Pertemuan dan percakapan antar pengguna adalah tanggung jawab pengguna. Kami tidak menjamin perilaku pengguna atau keakuratan informasinya, dan layanan dapat terhenti karena pemeliharaan atau gangguan.']],
    ['7. Perubahan dan kontak', [`Perubahan akan diumumkan di aplikasi. Kontak: WhatsApp ${WA}`]],
  ] },
  location: { title: 'Ketentuan Informasi Lokasi', sections: [
    ['1. Tujuan', ['Kami memakai perkiraan lokasi Anda untuk mencari orang terdekat, menampilkan peta, dan menyarankan pertemuan di sekitar.']],
    ['2. Yang dikumpulkan', ['Jika Anda mengizinkan lokasi, aplikasi membaca posisi dan hanya mengunggah sel kisi kasar (sekitar 1,2 km × 0,6 km). Jika Anda memilih kota/area sendiri, titik tengah perkiraannya yang dipakai.', 'Pengguna lain hanya melihat jarak perkiraan, tidak pernah posisi tepat Anda.']],
    ['3. Penyimpanan dan penghapusan', ['Data yang tidak diperbarui 15 menit hilang dari daftar. "Sembunyikan lokasi saya" menghapusnya dari server; keluar atau menghapus data juga menghapusnya.']],
    ['4. Penarikan persetujuan', ['Matikan izin lokasi di pengaturan perangkat atau aktifkan "Sembunyikan lokasi saya". Fitur tanpa lokasi (memilih kota, melihat per negara) tetap berfungsi.']],
    ['5. Berbagi demi keselamatan', ['Rencana keselamatan, SOS, dan berbagi lokasi dengan teman hanya dikirim ke orang yang Anda pilih, dan dapat dihentikan kapan saja.']],
    ['6. Kontak', [`WhatsApp ${WA}`]],
  ] },
};

export const LEGAL = { ko, en, id };
export const legalDoc = (kind, lang) => (LEGAL[lang] ?? LEGAL.en)[kind] ?? LEGAL.en[kind];
