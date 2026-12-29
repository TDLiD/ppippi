// 3D 지구본 → 대한민국 (캔버스, 외부 라이브러리 없음)
// 연출: 지구본이 돌다가(7초, 점점 느려짐) 대한민국 위에서 멈추고 → 카메라가 확대되며 지구 곡면이 지도로 바뀌고(해안선은 입체 지형처럼 솟아오름)
//       → 남쪽부터 점이 차올라 국토가 채워지고 → 전국 50여 곳에 핀이 차례로 꽂힌다(떨어지며 통통 튀고 파문이 퍼짐) → 한참 보여준 뒤 다시 지구본으로 돌아가 반복.
// - 육지 점: 피보나치 구(7000점) 중 육지 인덱스 비트마스크(약 1.2KB). 한반도 해안선: Natural Earth 10m(world-atlas, 공개 도메인)을 단순화한 약 9KB.
// - 드래그(가로)로 회전(확대 전), 화면 밖/탭 숨김 시 정지, 모션 줄이기 설정이면 핀이 모두 꽂힌 정지 화면 1장만 그린다.
import { getLang } from '../../i18n/index.js';
const N = 7000;
const MASK = 'AAAABJCQEBICAkLICYk6AAdgZEDMHJEhMfNsZp3Ft732tv/+yt9ffzv/f+XtvL21tf/3Vt7Oylv5Oytj5+Wk3J2VnTNzWmZOyMu5OSE7Z+7kzJyQm3Nzem7Oy825OT03p+b23Jyak3Nzcm5Ozc2pOT0np+bm3Iyek1MzOm5Ozcm4GTUnp2ZEnIye03Mzak5GzagYGTGnJ+ZUnJyYUzNiYk5MyKkYMTGjpuREjJiYUzMyakZOyMgZMTWjJmTUjJiS0RNiakZPyKgJMSWjpuTUnJqSUxNiSk5NyakpMSWnoOTUlJKSU1JiSk5JySgpJSWnpMSUnJKSU1BKSkpJiSgpJQWnpNQUlJICU1JKCkpJoagpJQWmpNRUkJoCQ0JKKkhJoSAoJRWGhFQQkJqKQ0JqCghJoSAgNQWEoFQUEJJCQkBqCAhFISEgNIWEoBQQEIrCQkAKCghFISEgBISEoBQQEIrCQkBKKAgBJaEgJBSFgpRQFALKQkFKKAgFJaEgBBSEgJJQEAJKQkEJKggAJamoABSEgIJQEAAKQlEBKggABamgABQEogJUEAAKQlEBKApEBaggABSEogJUEIgKQEEBKAhERaCoABSAogJUUAgKQEERKCAEBaCoGBSQgiJUQAwKSEERKCAGBeCgGBWQggJQQIwKSEERKCAEBaCgEBSQogJQQAgKQEEBOCAEBaCgEBSBggJQQAiKQEERKCIFBaCAEBSFggJQQAgKQEERKAoFBaDIABSBgiJQVAKKQJERKAoFRaCIABSBIiJQFAKKQBERKAJFRKAoABWBIiJQFIqKQBERKgJFRKAoCBWBIiBQBIqIQBEQKgJFQKAIGBGBIiBUBIqAQBEQIgJFQKAIGAGBIiBUBIqAQBEwIgJFQKAIEAGBAiBEBAqAAAEgAgIEQIAAEAABAkAAAAiAAAAgAAIEQAAAEAgBAkAAAAgAAAAgAAAAgAAAEAABAEAgAACAAAAgAAAAgEAAAAAAAEAAAAAAgQAAAAAAgAAAAAAAAEAAAAAAAQAAAAAAgAAAAAACAAAAAAAAAQAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAgIAQEFICSkhIiSgpIaWntPSWltbTe35ez+/5eT/v5+f1/P7f//8=';
const KR_SRC = '128365,38625;75,-120;33,-79;90,-137;79,-160;281,-326;140,-124;11,-65;36,-17;50,-110;29,-17;83,-115;11,-30;46,-42;51,-152;50,-58;4,-12;-22,-43;25,-163;33,-82;3,-43;-50,-113;25,-123;-7,-86;-50,-66;-4,-18;-4,-122;8,-25;14,-9;11,-61;14,-10;-11,-23;-21,-7;-18,-25;54,-46;18,-3;104,89;15,-10;18,-56;-54,-77;-11,-95;-29,-59;4,-37;-54,-112;21,-37;-11,-86;-43,-41;-11,41;-28,20;-8,-20;22,-10;4,-27;-4,-14;-29,-10;7,-45;-18,-24;15,-15;0,-14;-40,-15;-29,-24;-25,2;-18,-51;7,-20;-64,-91;-72,-5;3,-49;-21,-8;-40,28;-25,-23;-15,-38;-10,-5;-15,21;4,-31;-18,9;-18,-10;-7,6;-8,22;8,64;-40,-54;-14,-1;0,40;-8,0;-14,-40;-90,1;-11,29;-11,-27;-10,-5;-22,9;-11,16;-29,-8;-3,47;-15,-12;0,-15;-43,34;-21,-7;7,14;-22,57;-25,-35;25,-58;25,-30;-3,-22;29,-7;-51,-5;-21,31;-54,15;-47,-4;-11,-3;11,-20;-90,-27;-18,-36;0,-7;115,44;11,-30;-7,-24;-33,-8;-32,5;-7,-10;21,-17;-7,-76;11,-7;18,20;11,-13;-36,-47;-54,-4;0,15;32,9;-76,10;-14,24;32,13;-21,37;-33,-38;-25,-2;-21,23;-33,7;-11,-5;-7,-42;-68,2;-18,8;-4,24;-54,3;-11,12;4,108;14,35;-43,-47;-25,-2;18,-35;-40,-5;-25,-14;-29,41;-14,-57;-22,-16;-46,4;-11,-7;-33,15;-43,-2;-36,33;-11,-49;-68,-43;-32,43;-18,5;-11,-12;-4,-37;25,-41;44,-40;25,3;29,24;57,-2;18,8;-25,-111;-7,-12;-36,-10;-51,15;-18,-34;-14,0;14,-27;4,-52;-68,29;-11,15;-7,22;28,62;-28,54;-18,9;-15,81;-7,2;-32,-53;-119,-15;61,-24;0,-6;-65,-21;-3,-13;39,-3;7,-11;-10,-6;14,-39;58,-39;21,-25;-32,0;39,-14;11,-32;-21,-15;-29,-2;-61,27;-44,-15;-7,-8;15,-24;25,-7;36,9;21,-16;-64,-55;-18,6;-29,-16;14,-29;-25,-2;-94,103;-50,-20;7,-14;-47,14;-7,13;-3,16;36,23;39,53;15,5;0,-17;-18,-46;50,10;18,17;-22,69;33,36;18,-12;-4,-17;25,-25;18,5;26,40;-26,44;-39,-20;-43,46;-51,-76;-61,-4;-29,-27;-97,-47;-4,-32;-21,-27;7,-14;-54,-43;0,-43;-7,-6;-29,11;-11,-18;7,-24;-90,34;-7,20;4,98;-18,20;-11,-3;-22,-29;11,-33;-32,-9;29,-35;-54,-31;14,-3;4,-14;-36,4;-8,-22;-50,-19;-29,-94;-83,-7;8,47;-51,9;11,30;11,2;18,32;-4,10;-39,10;10,35;-18,4;4,24;18,11;54,5;-29,21;25,28;-18,5;-14,-13;-29,7;-11,-21;-75,-6;-11,25;-25,10;-11,15;-4,-10;-18,-5;-28,20;-4,11;11,10;21,0;-3,10;-51,22;18,101;11,10;22,-5;36,-51;-11,-30;25,-57;94,-26;7,17;-36,5;-22,24;4,24;-32,-17;-8,74;72,-5;4,-36;83,-47;-18,27;14,2;72,-27;18,5;-68,34;7,6;-72,56;-54,2;-18,12;-25,-7;-25,7;-4,10;29,18;29,-3;39,13;47,-27;29,-5;-4,38;11,11;25,5;69,-11;-8,11;36,9;-14,13;-22,4;-54,-4;0,32;15,29;-7,15;-15,4;-25,-19;7,-34;-36,-67;-29,5;15,22;-15,5;-28,-14;-29,6;-7,-14;-36,-5;-15,15;36,36;4,37;14,15;-29,46;4,15;36,30;-36,4;-29,-16;7,-32;-14,-10;-47,10;15,7;-29,29;47,0;-4,22;29,22;-7,22;-29,32;-36,18;7,-23;-7,-12;-15,0;-14,15;11,10;-25,27;-4,17;32,17;29,-24;25,41;11,-21;-7,-40;11,0;11,-22;43,-12;-4,-23;18,-19;25,47;4,34;-40,19;-43,54;-7,13;14,25;-10,6;-4,21;-54,-6;11,12;57,8;-21,7;25,23;0,44;29,42;21,-20;29,-3;-43,49;76,130;100,17;29,27;22,3;50,-37;-25,54;-14,7;-141,-19;-50,26;3,37;26,10;36,34;68,30;29,32;3,29;33,18;72,-1;36,-17;11,-15;10,32;-82,44;-4,13;25,15;69,-1;14,20;25,10;-29,19;-75,-26;-123,4;-3,42;-40,13;-43,-5;-4,31;191,15;15,8;18,-5;126,59;0,14;-80,-20;-36,-24;-61,-19;-18,7;-11,29;-36,40;11,16;-29,8;-21,32;-18,7;-18,-7;-25,22;-18,-2;-11,-25;-7,5;3,29;36,13;29,9;43,-10;-14,20;-54,27;32,67;15,9;-69,27;69,30;-8,14;-46,3;-29,22;0,7;14,0;-14,22;36,13;21,22;62,19;-62,0;-32,-32;-18,-4;-11,10;-14,49;32,33;-21,-2;-22,12;-14,55;54,9;10,22;-36,23;22,21;-7,15;-25,3;3,29;22,3;-22,27;-39,-30;7,-17;-4,-62;-18,-31;-57,22;10,73;-10,5;3,25;-11,10;-18,-1;-18,-41;-21,0;29,-39;3,-17;-11,-8;18,-25;-46,-29;-8,29;15,23;-29,39;7,20;-7,27;-43,-35;-51,-12;-14,5;-7,24;47,3;7,22;-11,15;-43,19;-7,-37;-18,-21;-4,58;36,56;22,-36;25,0;-18,27;39,-3;8,12;-44,6;15,34;-22,15;4,14;39,18;-3,-32;47,2;7,88;25,5;-4,-36;18,-49;-21,-25;7,-29;-29,-16;11,-22;25,15;40,-15;-29,57;11,10;29,-22;7,15;32,7;-29,20;26,4;18,42;-11,15;-58,17;4,14;14,-9;7,15;-7,9;-36,3;18,14;40,-10;0,16;54,-3;7,-13;-22,-29;8,-15;28,10;11,-21;-11,-18;0,-64;18,-12;33,106;32,-22;11,-22;22,-6;-15,33;-75,66;3,10;11,0;32,-30;33,0;-7,14;-54,25;-11,39;36,-5;90,-54;11,-14;-15,-22;11,-22;-4,-27;18,14;-3,33;21,31;15,5;79,-12;36,-27;4,-20;-18,-44;32,25;18,-7;7,-42;-7,-35;18,-44;-18,-22;18,-12;22,51;-8,23;40,-6;-43,47;83,24;46,25;18,35;-14,14;47,15;3,12;-61,-14;-11,-10;4,-30;-7,-9;-54,-1;-76,45;-14,27;61,5;-14,14;10,2;29,-9;-29,56;11,25;-14,5;-7,-10;-11,-49;-58,-3;-47,12;-3,50;11,17;46,27;54,7;8,7;-8,22;-32,-21;-25,5;-4,21;-43,-21;-43,-37;-29,4;4,17;18,16;-40,-3;0,25;40,14;10,13;-39,5;-22,36;15,8;36,0;43,-13;14,5;0,-22;15,-12;10,4;29,50;51,-7;-18,19;-119,20;-43,27;-4,10;32,34;-3,7;-51,5;-25,-25;-25,15;25,35;-43,26;-4,32;51,32;-36,-7;-7,10;3,42;-43,58;-25,162;68,-15;43,12;15,-9;7,-29;-7,-55;29,-21;64,-15;-75,49;21,58;-18,50;18,36;-18,7;-14,-9;-4,110;58,17;40,23;100,119;58,38;43,78;61,42;65,31;69,22;64,5;155,5;94,-22;90,17;191,13;46,-32;69,10;173,0;68,19;65,34;50,43;25,26;33,59;3,35;-10,51;7,14;83,40|126406,36459;25,-51;-68,3;-4,16;18,20;-25,-14;-11,5;22,36;-36,-4;7,26;-18,86;43,27;15,-17;-11,-25;22,-56;21,-17;-21,0;21,-15;0,-20|126295,37803;39,-2;7,-8;-21,-31;-65,7;-22,-8;-10,0;-4,10;14,32;29,12;33,-12|126946,33478;7,-13;-21,-14;7,-20;-65,-57;-32,-65;-61,-3;-40,-25;-101,-17;-32,-24;-43,-7;-94,-5;-43,11;-94,0;-29,-12;-18,-27;-18,-2;-39,37;-29,9;-29,25;-11,32;44,74;36,17;28,44;29,5;11,24;151,37;25,19;98,8;64,24;144,11;33,-5;25,-23;50,-17;15,-12;18,-42;14,13|127173,34483;61,-3;11,-16;-4,-18;-32,-22;-40,-7;-28,7;-22,13;4,19;-11,8;61,19|126381,34498;-7,-44;-29,-45;-11,-5;-25,20;-4,-22;-97,-44;-65,-3;11,33;-29,16;0,-22;-21,20;11,34;28,27;29,1;15,31;36,18;3,14;11,-12;32,7;-3,29;-25,15;7,8;32,-5;43,-35;26,13;32,-49|127781,34684;22,-14;14,-38;-3,-31;-15,-22;-25,5;-36,29;4,30;25,22;7,26;-14,13;3,9;33,1;0,-20;-15,-10|125989,34713;18,-21;-8,-15;-21,-20;-18,3;-36,10;-7,17;54,39;10,0;8,-13|126007,34780;0,-20;-22,7;-7,-10;-25,3;-22,-37;-14,-5;-18,8;-8,24;11,22;87,18;18,-10|126057,34914;4,13;21,-5;11,-25;-4,-14;-21,-20;-29,3;-54,-3;0,7;43,40;25,-3;4,7|128069,34816;-3,-78;-15,-8;4,-33;-43,12;-36,-10;-22,61;-18,7;-21,-24;-8,-30;-14,0;-25,8;-11,39;-29,110;11,17;22,10;10,27;33,17;36,-27;-11,-26;-25,-18;14,-34;33,-12;10,-17;69,15;39,-6|128750,34870;-7,-26;-8,-6;-14,5;22,-53;-58,19;-4,-22;-25,-30;36,-21;-14,-12;-94,-18;33,20;-18,14;7,27;-33,-14;-10,5;-4,24;32,10;15,44;-15,7;-61,-34;-39,40;3,31;29,18;50,12;72,-20;-28,32;-8,32;83,32;-11,19;22,28;22,-15;-8,-52;18,-30;-21,-60;29,12;7,-18|126111,35050;-54,12;11,41;36,17;25,23;36,0;-36,-22;-4,-10;18,-29;-21,-11;-11,-21|126565,37514;18,-24;-76,-25;-65,-44;-21,2;-22,22;-32,-2;-8,30;15,-1;47,25;54,2;18,8;7,24;14,3;51,-20|130903,37546;18,-10;0,-25;-25,-48;-18,-8;-51,17;-21,35;7,15;90,24|126356,37695;25,-26;-11,-11;-21,0;-69,42;11,5;18,37;18,0;4,-25;25,-22|126507,37597;-32,13;-65,-8;-40,29;33,6;14,15;-50,75;3,59;15,13;21,22;18,4;94,-58;-4,-44;15,-27;0,-45;14,-20;-14,-6;-22,-28|124732,37980;11,-25;-14,-9;-22,10;-29,-3;0,-12;22,-5;7,-3;-22,-14;-39,5;-33,21;11,35;25,-7;54,15;29,-8|127533,34451;4,-17;-44,-20;-39,39;3,20;29,-12;25,8;22,-18|127781,34507;11,-16;-21,-3;-44,29;-21,17;43,17;32,-44|126100,34596;0,-37;-43,-27;-25,7;21,10;-21,7;3,6;29,2;18,17;-21,40;39,-15;0,-10|126039,34569;-11,-3;-7,5;-4,35;4,19;7,10;15,-24;10,-13;8,-14;-4,-12;-7,-1;-11,-2|125445,34689;14,-2;-50,-59;-11,4;-7,15;22,45;18,7;14,-10|126176,34733;3,-20;-7,-9;-14,-1;-18,20;-29,-5;-43,52;50,0;47,-15;11,-22|126169,34792;-4,-22;-18,-8;-43,20;-11,5;11,7;47,15;18,-17|126079,34822;-15,21;4,8;43,2;11,25;21,2;8,-9;3,-6;-14,-7;3,-25;-25,-9;-3,-20;-18,-5;-18,23|128073,34844;11,-8;-11,-2;-47,9;-25,-7;-29,10;-3,29;32,39;18,3;4,-12;-11,-35;7,-4;25,27;29,-49|128843,35022;-3,-21;-15,-8;-18,32;4,8;-7,24;32,3;7,-38|126259,35570;-8,17;26,26;25,6;7,-8;-50,-41|126100,37229;-11,1;15,37;47,-28;3,-14;-21,-13;-22,3;-11,14|126485,37279;15,-18;-18,-7;-11,-20;-14,-2;-22,7;0,25;25,17;25,-2|126615,37256;0,-24;-54,-32;-22,-2;11,17;-3,12;14,12;-7,27;-15,17;22,-4;14,9;4,-17;36,-15|124718,37847;7,-9;-11,-29;-29,-10;-7,26;40,22|125128,34049;-39,30;14,17;11,-3;25,-42;-11,-2|126601,34169;14,-17;-32,5;-33,-24;-32,-6;-11,12;7,30;18,10;69,-10|126673,34154;7,-7;-15,-29;-10,-1;-18,25;7,56;25,-9;-7,-23;11,-12|126910,34198;15,-14;-11,-27;-25,-5;-29,10;-7,-3;-4,15;11,29;21,10;29,-15|126611,34218;8,-14;-11,-17;-25,-1;7,-7;-7,-3;-33,15;4,15;7,29;50,-17|126089,34307;-3,-23;-36,-4;-29,16;4,15;64,-4|126853,34309;-11,-5;-22,22;-32,-5;-29,12;25,10;18,-4;36,14;47,-7;7,-12;-14,-22;-25,-3|127090,34345;7,-7;-25,5;-7,-4;7,-5;-32,-22;-4,9;15,10;-26,8;-7,12;-25,7;32,24;22,-24;29,2;14,-15|126763,34309;7,-20;-29,10;-11,-10;-39,12;3,20;-32,3;-18,14;-4,35;15,22;32,7;36,-20;22,-58;18,-15|126763,34383;-11,4;3,6;47,43;33,1;7,-5;-7,-11;18,-14;7,-14;-36,2;-29,-17;-18,-23;-14,28|128296,34640;-14,-20;-47,-10;4,17;-15,6;7,19;40,-14;0,-6;25,8|128386,34821;43,6;11,-20;0,-13;-18,-5;15,-9;-15,-17;-14,0;-11,15;-29,19;11,5;-7,15;-40,9;18,10;36,-15|128239,34836;21,-22;-21,-17;-11,2;-22,22;22,18;11,-3|126341,34865;18,-7;4,-20;-22,-16;-10,4;10,12;-36,18;-68,-8;-7,6;7,6;43,13;18,14;-11,27;11,3;47,-20;-25,-16;0,-15;21,-1|126233,35047;-50,15;-25,32;18,12;61,-8;-18,-21;29,-13;18,-31;-7,-11;-15,5;-11,20';
const GA = Math.PI * (3 - Math.sqrt(5));
const D2R = Math.PI / 180;

// [위도, 경도, 주요 도시(1이면 이름표), 한글, 영문, 이름표 위치 보정 dx(px, 화면 비율)]
const PINS = [
  [37.566, 126.978, 1, '서울', 'Seoul', 0], [37.456, 126.705, 1, '인천', 'Incheon', -1], [37.263, 127.029, 0], [37.881, 127.73, 0], [37.752, 128.876, 1, '강릉', 'Gangneung', 0],
  [38.207, 128.592, 0], [37.342, 127.92, 0], [36.815, 127.114, 0], [36.642, 127.489, 0], [36.351, 127.385, 1, '대전', 'Daejeon', 0],
  [36.48, 127.289, 0], [35.968, 126.737, 0], [35.824, 127.148, 1, '전주', 'Jeonju', -0.5], [35.16, 126.851, 1, '광주', 'Gwangju', -0.5], [34.812, 126.392, 0],
  [34.76, 127.662, 0], [34.95, 127.487, 0], [35.18, 128.107, 0], [35.228, 128.681, 0], [35.18, 129.075, 1, '부산', 'Busan', 0.3],
  [35.538, 129.311, 1, '울산', 'Ulsan', 0.6], [36.019, 129.343, 0], [35.856, 129.225, 0], [35.871, 128.601, 1, '대구', 'Daegu', -0.2], [36.119, 128.344, 0],
  [36.568, 128.73, 0], [37.132, 128.191, 0], [33.499, 126.531, 1, '제주', 'Jeju', 0], [33.254, 126.56, 0], [36.745, 126.298, 0],
  [36.785, 126.45, 0], [36.446, 127.119, 0], [36.187, 127.099, 0], [35.416, 127.39, 0], [36.14, 128.114, 0],
  [36.587, 128.187, 0], [34.854, 128.433, 0], [34.88, 128.621, 0], [37.45, 129.165, 0], [37.524, 129.114, 0],
  [38.075, 128.619, 0], [37.697, 127.888, 0], [37.76, 126.78, 0], [36.992, 127.113, 0], [36.806, 128.624, 0],
  [36.993, 129.4, 0], [34.573, 126.599, 0], [34.771, 127.08, 0], [37.485, 130.906, 0],
];
const KR_LON = 127.9, KR_LAT = 35.8, PITCH = 34 * D2R;       // 확대 후 화면 중심(경도·위도)과 카메라 기울기
const T = { ROT: 7, ZS: 5.4, ZE: 8.4, PIN0: 8.2, OUT: 19.5, ZOUT: 2.4, LOOP: 21.9 }; // 연출 타임라인(초)

const vec = (lat, lon) => { const p = lat * D2R, l = lon * D2R; return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / m, v[1] / m, v[2] / m]; };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease3 = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const smooth = (u) => u * u * (3 - 2 * u);

export function landPoints() {
  const bin = atob(MASK), pts = [];
  for (let i = 0; i < N; i++) {
    if (!((bin.charCodeAt(i >> 3) >> (i & 7)) & 1)) continue;
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), l = GA * i;
    pts.push([r * Math.sin(l), y, r * Math.cos(l)]);
  }
  return pts;
}

// 한반도 해안선(경도·위도 ×1000, 델타 인코딩) → 고리 목록 [[lon,lat],...]
let KR_CACHE = null;
function koreaData() {
  if (KR_CACHE) return KR_CACHE;
  const rings = KR_SRC.split('|').map((r) => { let x = 0, y = 0; return r.split(';').map((p, i) => { const [a, b] = p.split(',').map(Number); if (i) { x += a; y += b; } else { x = a; y = b; } return [x / 1000, y / 1000]; }); });
  const inside = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const dots = []; // [vx,vy,vz, lat, rnd]
  let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (const ring of rings) {
    let x0 = 999, x1 = -999, y0 = 999, y1 = -999;
    for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const step = ring.length > 60 ? 0.05 : 0.03;
    for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) if (inside(ring, x, y)) { const v = vec(y + (rnd() - 0.5) * step * 0.5, x + (rnd() - 0.5) * step * 0.5); dots.push([v[0], v[1], v[2], y, rnd()]); }
  }
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a / 2); };
  const shown = rings.filter((r, i) => i === 0 || area(r) >= 0.01 || r[0][0] > 130); // 아주 작은 섬은 벽이 머리카락처럼 보여 제외(울릉도는 포함)
  KR_CACHE = { rings: shown.map((r) => r.map(([x, y]) => vec(y, x))), main: 0, dots };
  return KR_CACHE;
}

// 네온 궤도 링 2개(화면 기준 고정): 분홍(A) · 파랑(B)
const RING_R = 1.36, RING_TILT = 24 * D2R, RING_ROLL = -18 * D2R;
const RING2_R = 1.5, RING2_TILT = 20 * D2R, RING2_ROLL = 14 * D2R;
const ringPointOf = (a, R0, tl, rl) => {
  const x = Math.cos(a) * R0, z = Math.sin(a) * R0;
  const y1 = -z * Math.sin(tl), z1 = z * Math.cos(tl);
  return [x * Math.cos(rl) - y1 * Math.sin(rl), x * Math.sin(rl) + y1 * Math.cos(rl), z1];
};
const ringPoint = (a) => ringPointOf(a, RING_R, RING_TILT, RING_ROLL);

/** 지구본을 container 에 그린다. 반환: { destroy } */
// 세계 순회 모드 타임라인(초): 첫 바퀴는 7초 회전 후 첫 지점 도착, 이후 지점마다 2.2초 이동 + 2.4초 머무름
const W_INTRO0 = 6.4, W_INTRO = 3.4, W_STEP = 4.6, W_TRAVEL = 2.2, W_HOLD = 3.2;
const wrapLon = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const lerpLon = (a, b, u) => a + wrapLon(b - a) * u;

/** 지구본을 container 에 그린다. opts.mode='world' + opts.stops 이면 한국 확대 없이 여러 도시를 차례로 돈다. 반환: { destroy } */
/** v6.21.0: 한 장 그리는 데 걸린 시간(ms) → 다음 장까지의 간격(ms). 약 30fps 를 넘지 않고, 느린 기기는 15fps 까지 낮춰 CPU 여유를 남긴다 */
export const frameGap = (cost, touch = false) => Math.min(66, Math.max(touch ? 42 : 31, cost * 3));

export function createGlobe(container, opts = {}) {
  const stops = Array.isArray(opts.stops) && opts.stops.length ? opts.stops : null;
  // 연출 종류: 'korea'(한반도 확대) · 'zoom'(opts.zoom 의 지역 확대 — 해안선·핀을 호출자가 준다) · 'tour'(확대 없이 도시 순회, 해안선 데이터를 못 받았을 때의 대체)
  const zm = opts.zoom && opts.zoom.region ? opts.zoom : null;
  const koreaMode = !(opts.mode === 'world' && stops && !zm); // 확대 연출을 쓰는가(한국 또는 지역)
  const isKr = koreaMode && !zm;
  const ZL = isKr ? KR_LAT : zm ? zm.lat : KR_LAT, ZO = isKr ? KR_LON : zm ? zm.lon : KR_LON; // 확대 후 화면 중심
  const canvas = document.createElement('canvas');
  canvas.className = 'globe-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { destroy() { canvas.remove(); } };

  const land = landPoints();
  const kr = isKr ? koreaData() : zm ? { rings: zm.region.rings.map((r) => r.map(([x, y]) => vec(y, x))), dots: zm.region.dots.map(([x, y, q]) => { const v = vec(y, x); return [v[0], v[1], v[2], y, q]; }) } : null;
  const sigLL = isKr ? [37.566, 126.978] : zm ? zm.signal : [37.566, 126.978];
  const seoul = vec(sigLL[0], sigLL[1]); // 지구본 시기에 먼저 깜빡이는 점(한국은 서울, 지역은 내 위치)
  const PL = isKr ? PINS : zm ? zm.pins : PINS;
  const ring = Array.from({ length: 121 }, (_, i) => ringPoint((i / 120) * 6.2832));
  const ring2 = Array.from({ length: 121 }, (_, i) => ringPointOf((i / 120) * 6.2832, RING2_R, RING2_TILT, RING2_ROLL));
  const order = PL.map((p, i) => ({ i, d: Math.hypot(p[0] - sigLL[0], (p[1] - sigLL[1]) * 0.81) })).sort((a, b) => a.d - b.d).map((o) => o.i); // 서울에서 바깥으로
  const rank = []; order.forEach((pi, r) => { rank[pi] = r; });
  const pins = PL.map(([la, lo, major, ko, en, dx], i) => ({ v: vec(la, lo), major: !!major, ko, en, dx: dx || 0, t0: T.PIN0 + rank[i] * (isKr ? 0.062 : 0.32), i }));
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = Array.from({ length: 110 }, () => ({ x: rnd(), y: rnd(), r: 0.35 + rnd() * 1.2, p: rnd() * 6.28, s: 0.8 + rnd() * 2 }));

  let W = 0, H = 0, dpr = 1, R = 0, cx = 0, cy = 0, ZMAX = 30;
  let theta = ZO * D2R, tilt = 14 * D2R, off = 0;
  let velocity = 0, dragging = false, lastX = 0, lastMove = 0;
  let raf = 0, running = false, visible = true, t0 = performance.now(), last = t0;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('lite');

  const touchDev = !!window.matchMedia?.('(pointer: coarse)').matches; let lastDraw = 0; let cost = 8; // v6.21.0: 초당 약 30장이면 충분하다(끌어서 돌릴 때만 최대 속도)
  let dprCap = touchDev || (navigator.hardwareConcurrency || 4) <= 4 ? 1.5 : 2; // v4.1.0: 저사양 기기는 해상도를 낮춰 부하 감소
  let slow = 0;
  const resize = () => {
    const r = container.getBoundingClientRect();
    dpr = Math.min(dprCap, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    R = Math.min(W * 0.33, H * 0.35); cx = W / 2; cy = H * 0.47;
    const wRad = 5.6 * Math.cos(ZL * D2R) * D2R, hRad = 5.7 * D2R * Math.cos(PITCH);
    ZMAX = Math.min((W * 0.84) / wRad, (H * 0.66) / hRad) / R;
    draw(performance.now());
  };

  let c = 1, s = 0, ct = 1, st = 0;
  function rot(v, k = 1) {
    const x = v[0] * c - v[2] * s, z = v[0] * s + v[2] * c;
    return [x * k, (v[1] * ct - z * st) * k, (v[1] * st + z * ct) * k];
  }
  // 카메라(확대·이동) 상태: 구의 중심(ccx,ccy)과 반지름 Rz
  let ccx = 0, ccy = 0, Rz = 1;
  const scr = (p) => [ccx + Rz * p[0], ccy - Rz * p[1]];
  const scrFix = (p) => [cx + R * p[0], cy - R * p[1]]; // 확대와 무관한 고정 좌표(궤도 링)
  const visibleAt = (p) => p[2] > 0 || p[0] * p[0] + p[1] * p[1] > 1;
  const strokePath = (pts, test, style, width, fix) => {
    ctx.lineWidth = width; ctx.strokeStyle = style; ctx.beginPath(); let pen = false;
    for (const p of pts) { if (!test(p)) { pen = false; continue; } const [x, y] = fix ? scrFix(p) : scr(p); if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; } }
    ctx.stroke();
  };

  // ── 세계 순회 모드 ──
  const WN = stops ? stops.length : 0;
  const wBody = (WN - 1) * W_STEP + W_HOLD;
  const wTilt = (lat) => Math.max(-48, Math.min(52, lat * 0.85 + 3));
  /** 시각 → 카메라(경도·기울기), 각 지점 도착 시각(arr), 이번 바퀴 경과 시간(tq) */
  function worldState(time) {
    const c0 = W_INTRO0 + wBody, c1 = W_INTRO + wBody;
    const first = time < c0;
    const tq = reduce ? 1e6 : first ? time : (time - c0) % c1;
    const intro = first ? W_INTRO0 : W_INTRO;
    const arr = stops.map((_, j) => intro + j * W_STEP); // j번째 지점 도착 시각(이동은 도착 전 W_TRAVEL 초 동안)
    let lon, lat;
    const last = stops[WN - 1], f0 = stops[0];
    if (reduce) { lon = f0.lon; lat = f0.lat; }
    else if (tq < intro) {
      const u = clamp01(tq / intro);
      if (first) { const e = 1 - (1 - u) * (1 - u); lon = f0.lon + 360 * (1 - e); lat = 14 + (f0.lat - 14) * smooth(clamp01(u * 1.15)); }
      else { const e = smooth(u); lon = lerpLon(last.lon, f0.lon, e); lat = last.lat + (f0.lat - last.lat) * e; }
    } else {
      let j = 0; while (j + 1 < WN && tq >= arr[j + 1] - W_TRAVEL) j++;
      const a = stops[j], b = stops[Math.min(WN - 1, j + 1)];
      const u = j + 1 < WN ? clamp01((tq - (arr[j + 1] - W_TRAVEL)) / W_TRAVEL) : 0, e = smooth(u);
      lon = lerpLon(a.lon, b.lon, e); lat = a.lat + (b.lat - a.lat) * e;
    }
    return { lon: wrapLon(lon), tilt: wTilt(lat), arr, tq };
  }
  /** 도시 위에 꽂히는 핀(낙하→통통→파문→이름표). 구면 위의 점이라 radial 로 솟는다 */
  function worldPins(ws, time, u) {
    const ko = getLang() === 'ko';
    stops.forEach((st, j) => {
      const lt = reduce ? 5 : ws.tq - ws.arr[j];
      if (lt < 0) return;
      const v = vec(st.lat, st.lon), p = rot(v);
      if (p[2] < 0.06) return;
      const face = clamp01((p[2] - 0.06) / 0.2), main = j === 0;
      const sz = main ? 1.25 : 1;
      let drop = 0;
      if (lt < 0.42) drop = 110 * (1 - (lt / 0.42) * (lt / 0.42));
      else if (lt < 0.72) drop = 12 * Math.sin(Math.PI * ((lt - 0.42) / 0.3)) * (1 - (lt - 0.42) / 0.3);
      const [bx, by] = scr(p), tipP = scr(rot(v, 1.085));
      const stem = Math.max(u * 2.2, Math.hypot(tipP[0] - bx, tipP[1] - by)) * sz;
      const hr = u * 0.95 * sz, tx = bx + (tipP[0] - bx) * 0.4, ty = by - stem * 0.9 - drop, a = face * clamp01(lt / 0.12);
      const blink = 0.5 + 0.5 * Math.sin(time * 3.2 + j * 2.1);
      ctx.globalAlpha = a;
      // 구면 위 파문
      const land = lt - 0.42;
      if (land > 0) {
        const ph = land < 1.6 ? land / 1.6 : ((time * 0.4 + j * 0.31) % 1);
        const rho = (1.2 + 7.5 * ph) * (main ? 1.2 : 0.9);
        ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(255,130,175,${(1 - ph) * (land < 1.6 ? 0.9 : 0.4)})`; ctx.beginPath(); let pen = false;
        for (let k = 0; k <= 40; k++) {
          const ang = (k / 40) * 6.2832, q = rot(vec(Math.max(-89, Math.min(89, st.lat + rho * Math.cos(ang))), st.lon + (rho * Math.sin(ang)) / Math.max(0.2, Math.cos(st.lat * D2R))));
          if (q[2] < 0.02) { pen = false; continue; }
          const [x, y] = scr(q); if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
        }
        ctx.stroke();
      }
      ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, u * 0.2 * sz); ctx.strokeStyle = 'rgba(255,240,215,0.92)';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty + hr * 0.6); ctx.stroke();
      const haloR = hr * (1.6 + 0.9 * blink);
      let gg = ctx.createRadialGradient(tx, ty, hr * 0.3, tx, ty, haloR);
      gg.addColorStop(0, `rgba(255,90,140,${0.28 + 0.4 * blink})`); gg.addColorStop(1, 'rgba(255,90,140,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, haloR, 0, 6.2832); ctx.fill();
      gg = ctx.createRadialGradient(tx - hr * 0.35, ty - hr * 0.4, hr * 0.1, tx, ty, hr);
      gg.addColorStop(0, '#fff0f4'); gg.addColorStop(0.4, blink > 0.45 ? '#ff6a9a' : '#ff3d7f'); gg.addColorStop(1, '#a3103f');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, hr, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(tx - hr * 0.32, ty - hr * 0.36, hr * 0.22, 0, 6.2832); ctx.fill();
      const label = st.here ? opts.hereLabel : ko ? st.ko : st.en;
      if (label && land > 0.25 && (main || ws.tq - ws.arr[j] < W_STEP + 0.5)) {
        const fs = Math.max(10, u * 1.5); ctx.font = `800 ${fs}px system-ui, sans-serif`;
        const w = ctx.measureText(label).width + fs * 1.0, h2 = fs * 1.5, lx = tx - w / 2, ly = ty - hr - h2 - 4;
        ctx.globalAlpha = a * clamp01((land - 0.25) / 0.3);
        ctx.fillStyle = 'rgba(14,10,38,0.84)'; ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 1;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx, ly, w, h2, h2 / 2); else ctx.rect(lx, ly, w, h2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe3a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, lx + w / 2, ly + h2 / 2 + 0.5);
      }
      ctx.globalAlpha = 1;
    });
  }

  function draw(now) {
    const time = (now - t0) / 1000;
    // v6.9.0: 내 나라(위치 기반) 연출은 한 바퀴(회전 → 확대 → 핀 → 축소) 뒤에 반복하지 않고, 지구본이 내 나라 쪽으로 멈춰 서서 크게 핀이 꽂힌 채 남는다
    const finalT = koreaMode && !reduce ? Math.max(0, time - T.LOOP) : 0, inFinal = koreaMode && !reduce && time >= T.LOOP;
    const tq = reduce ? T.PIN0 + 6 : inFinal ? T.OUT + T.ZOUT : time % T.LOOP;
    // ── 연출 상태 ──
    const rotU = clamp01(tq / T.ROT), rotE = 1 - (1 - rotU) * (1 - rotU);
    const zIn = ease3(clamp01((tq - T.ZS) / (T.ZE - T.ZS)));
    const zOut = ease3(clamp01((tq - T.OUT) / T.ZOUT));
    const zp = !koreaMode ? 0 : reduce ? 1 : zIn * (1 - zOut);
    const ws = koreaMode ? null : worldState(time);
    if (koreaMode) {
      theta = ZO * D2R + (reduce ? 0 : 6.2832 * (1 - rotE)) + off + (inFinal ? Math.sin(finalT * 0.45) * 0.16 * smooth(clamp01(finalT / 2)) : 0); // 최종 상태: ±9° 천천히 흔들리며 입체감 유지
      tilt = (14 + (ZL - 14 - PITCH / D2R) * smooth(clamp01(tq / T.ROT * 1.15))) * D2R;
      if (zOut > 0 || reduce) tilt = (ZL - PITCH / D2R) * D2R;
      if (inFinal) tilt = ((ZL - PITCH / D2R) + (ZL * 0.9 - (ZL - PITCH / D2R)) * smooth(clamp01(finalT / 2.2))) * D2R; // 최종: 내 나라가 지구본 정면에 오도록 천천히 기울임
    } else { theta = ws.lon * D2R + off; tilt = ws.tilt * D2R; }
    c = Math.cos(theta); s = Math.sin(theta); ct = Math.cos(tilt); st = Math.sin(tilt);
    const kc = koreaMode ? rot(vec(ZL, ZO)) : [0, 0, -1];
    const zoom = Math.exp(Math.log(ZMAX) * zp);
    Rz = R * zoom;
    { const kx = cx + R * kc[0] * (1 - zp), ky = cy + (H * 0.52 - cy) * zp - R * kc[1] * (1 - zp); ccx = kx - Rz * kc[0]; ccy = ky + Rz * kc[1]; } // 한반도가 화면 중앙(약간 아래)으로 이동
    const mapA = isKr ? smooth(clamp01((zp - 0.2) / 0.5)) : smooth(clamp01((zp - 0.4) / 0.5)); // 지역 확대는 잘린 가장자리가 안 보이도록 더 늦게 나타난다         // 지도 요소의 나타남(0~1)
    const globeA = 1 - smooth(clamp01(zp / 0.7));           // 지구본 요소의 사라짐(1~0)
    const u = Math.max(5, Math.min(W, H) * 0.0125);         // 핀 크기 단위(px)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 별
    for (const q of stars) {
      const tw = 0.5 + 0.5 * Math.sin(time * q.s + q.p);
      ctx.globalAlpha = 0.15 + 0.7 * tw; ctx.fillStyle = q.r > 1.1 ? '#ffe9b0' : '#cdd6ff';
      ctx.beginPath(); ctx.arc(q.x * W, q.y * H, q.r * (0.7 + 0.5 * tw), 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 후광: 지구본 시기에는 구 주변, 확대 후에는 지도 바닥의 금빛 노을
    let g = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.75);
    g.addColorStop(0, 'rgba(90,110,200,0.26)'); g.addColorStop(0.3, 'rgba(240,190,100,0.13)'); g.addColorStop(0.65, 'rgba(60,60,170,0.10)'); g.addColorStop(1, 'rgba(30,30,90,0)');
    ctx.globalAlpha = globeA; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.75, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1;
    if (mapA > 0) {
      const rr = Math.max(W, H) * 0.62;
      g = ctx.createRadialGradient(cx, cy * 1.02, rr * 0.1, cx, cy * 1.02, rr);
      g.addColorStop(0, 'rgba(255,170,90,0.26)'); g.addColorStop(0.45, 'rgba(255,60,130,0.12)'); g.addColorStop(1, 'rgba(30,30,90,0)');
      ctx.globalAlpha = mapA; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    }

    if (globeA > 0.01) { // 뒤쪽 궤도(구 뒤로 지나가는 부분 포함 전체를 흐리게)
      ctx.globalAlpha = globeA; ctx.lineCap = 'round';
      strokePath(ring2, visibleAt, 'rgba(100,150,210,0.2)', 4, true); strokePath(ring2, visibleAt, 'rgba(130,180,230,0.5)', 1.2, true);
      strokePath(ring, visibleAt, 'rgba(240,190,100,0.2)', 4.5, true); strokePath(ring, visibleAt, 'rgba(255,215,140,0.5)', 1.3, true);
      ctx.globalAlpha = 1;
    }

    // 구 본체(확대되면 화면을 덮는 지면이 된다)
    if (zoom < 3) {
      // 바다: 왼쪽 위에서 비추는 빛 → 푸른 보라 그라데이션(입체감)
      g = ctx.createRadialGradient(ccx - Rz * 0.42, ccy - Rz * 0.46, Rz * 0.05, ccx - Rz * 0.1, ccy - Rz * 0.1, Rz * 1.08);
      g.addColorStop(0, '#2a3070'); g.addColorStop(0.3, '#171b4a'); g.addColorStop(0.62, '#0a0c28'); g.addColorStop(1, '#030412');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ccx, ccy, Rz, 0, 6.2832); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(ccx, ccy, Rz, 0, 6.2832); ctx.clip();
      // 어두운 쪽(오른쪽 아래) 그림자 — 낮/밤 경계가 부드럽게 번진다
      g = ctx.createRadialGradient(ccx + Rz * 0.62, ccy + Rz * 0.5, Rz * 0.15, ccx + Rz * 0.62, ccy + Rz * 0.5, Rz * 1.35);
      g.addColorStop(0, 'rgba(1,0,18,0.88)'); g.addColorStop(0.55, 'rgba(1,0,18,0.45)'); g.addColorStop(1, 'rgba(1,0,18,0)');
      ctx.fillStyle = g; ctx.fillRect(ccx - Rz, ccy - Rz, Rz * 2, Rz * 2);
      // 가장자리 대기(림 라이트): 푸른색 → 분홍
      g = ctx.createRadialGradient(ccx, ccy, Rz * 0.74, ccx, ccy, Rz);
      g.addColorStop(0, 'rgba(120,170,255,0)'); g.addColorStop(0.72, 'rgba(120,170,255,0.18)'); g.addColorStop(1, 'rgba(245,205,120,0.5)');
      ctx.fillStyle = g; ctx.fillRect(ccx - Rz, ccy - Rz, Rz * 2, Rz * 2);
      // 하이라이트(반짝이는 반사)
      g = ctx.createRadialGradient(ccx - Rz * 0.48, ccy - Rz * 0.52, 0, ccx - Rz * 0.48, ccy - Rz * 0.52, Rz * 0.42);
      g.addColorStop(0, 'rgba(235,240,255,0.26)'); g.addColorStop(1, 'rgba(235,240,255,0)');
      ctx.fillStyle = g; ctx.fillRect(ccx - Rz, ccy - Rz, Rz * 2, Rz * 2);
      ctx.restore();
      // 바깥 대기 글로우
      g = ctx.createRadialGradient(ccx, ccy, Rz * 0.96, ccx, ccy, Rz * 1.13); // 안쪽(0)은 투명으로 시작해야 구 전체가 뿌옇게 덮이지 않는다
      g.addColorStop(0, 'rgba(140,170,255,0)'); g.addColorStop(0.23, 'rgba(150,175,235,0.4)'); g.addColorStop(0.6, 'rgba(240,190,100,0.13)'); g.addColorStop(1, 'rgba(240,190,100,0)');
      ctx.globalAlpha = globeA; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ccx, ccy, Rz * 1.13, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1;
    } else {
      g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d0a33'); g.addColorStop(0.55, '#150f48'); g.addColorStop(1, '#0a0624');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // 위·경선: 지구본 시기엔 30°, 확대 후엔 1° 격자(지도 눈금)
    const line = (fn, n, alpha) => {
      ctx.lineWidth = 0.7; ctx.strokeStyle = `rgba(255,214,150,${alpha})`; ctx.beginPath(); let pen = false;
      for (let i = 0; i <= n; i++) {
        const p = rot(fn(i / n));
        if (p[2] < 0) { pen = false; continue; }
        const [x, y] = scr(p); if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
      }
      ctx.stroke();
    };
    if (globeA > 0.02) {
      for (let la = -60; la <= 60; la += 30) line((q) => vec(la, -180 + 360 * q), 72, 0.13 * globeA);
      for (let lo = -180; lo < 180; lo += 30) line((q) => vec(-90 + 180 * q, lo), 48, 0.13 * globeA);
    }
    if (mapA > 0.02) {
      const gl0 = Math.floor(ZL - 3.8), go0 = Math.floor(ZO - 4.9);
      for (let la = gl0; la <= gl0 + 8; la += 1) line((q) => vec(la, go0 + 9 * q), 16, 0.12 * mapA);
      for (let lo = go0; lo <= go0 + 9; lo += 1) line((q) => vec(gl0 + 8 * q, lo), 16, 0.12 * mapA);
    }

    // 세계 육지 점(확대되면서 사라짐)
    if (globeA > 0.02) {
      for (const p0 of land) {
        const p = rot(p0);
        if (p[2] < -0.02) { if (globeA > 0.5) { ctx.fillStyle = `rgba(255,214,150,${0.07 * globeA})`; const [x, y] = scr(p); ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4); } continue; }
        const lit = Math.max(0, Math.min(1, 0.5 + 0.62 * (-0.55 * p[0] + 0.45 * p[1] + 0.7 * p[2])));
        const r = Rz * 0.0072 * (0.55 + 0.7 * p[2]);
        const [x, y] = scr(p);
        ctx.fillStyle = `rgba(${150 + 105 * lit | 0},${190 + 55 * lit | 0},${120 + 40 * lit | 0},${(0.3 + 0.7 * lit * (0.4 + 0.6 * p[2])) * globeA})`; // 밝은 쪽은 연한 금록, 어두운 쪽은 푸르게 가라앉음
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      }
    }

    // ───────── 대한민국 ─────────
    if (koreaMode && kc[2] > 0.05) {
      const facing = clamp01((kc[2] - 0.05) / 0.25);
      const hv = (0.0042 * smooth(clamp01(zp / 0.9))) ;           // 솟아오르는 높이(반지름 비율)
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
      // 지구본 시기의 강조: 한반도 위에 금빛 노을
      const topPath = (ringVecs, k) => { ctx.beginPath(); ringVecs.forEach((v, i) => { const [x, y] = scr(rot(v, k)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); };
      const lift = 1 + hv;
      // 그림자/바닥
      ctx.globalAlpha = facing;
      for (const rv of kr.rings) { topPath(rv, 1); ctx.fillStyle = `rgba(20,8,50,${0.55 * mapA})`; ctx.fill(); }
      // 측벽(남쪽을 향한 면만, 뒤→앞 순서)
      if (hv > 0.0002) {
        const walls = [];
        for (const rv of kr.rings) {
          const top = rv.map((v) => scr(rot(v, lift))), bot = rv.map((v) => scr(rot(v, 1)));
          let area = 0; for (let i = 0; i < top.length; i++) { const a = top[i], b = top[(i + 1) % top.length]; area += a[0] * b[1] - b[0] * a[1]; }
          const sgn = area > 0 ? 1 : -1;
          for (let i = 0; i < top.length; i++) {
            const j = (i + 1) % top.length, ex = top[j][0] - top[i][0], ey = top[j][1] - top[i][1], L = Math.hypot(ex, ey) || 1;
            const ny = (sgn * ex) / L; // 바깥 법선의 화면 y 성분(양수 = 화면 아래쪽 = 보는 쪽)
            if (ny <= 0.02) continue;
            walls.push({ y: (bot[i][1] + bot[j][1]) / 2, ny, q: [bot[i], bot[j], top[j], top[i]] });
          }
        }
        walls.sort((a, b) => a.y - b.y);
        for (const w of walls) {
          const b = 0.3 + 0.7 * w.ny;
          ctx.fillStyle = `rgba(${95 + 130 * b | 0},${55 + 95 * b | 0},${30 + 40 * b | 0},${0.95 * mapA})`;
          ctx.beginPath(); ctx.moveTo(w.q[0][0], w.q[0][1]); for (let k = 1; k < 4; k++) ctx.lineTo(w.q[k][0], w.q[k][1]); ctx.closePath(); ctx.fill();
        }
      }
      // 윗면: 반투명 금빛 + 점 채움(남→북으로 차오름) + 해안선 발광
      const reveal = reduce ? 99 : ZL - 2.9 + 6.0 * smooth(clamp01((tq - (T.ZE - 0.9)) / 2.0));
      for (let k = 0; k < kr.rings.length; k++) {
        topPath(kr.rings[k], lift);
        const fa = (isKr || inFinal ? 0.2 + 0.2 * pulse * (1 - mapA) : 0) + 0.42 * mapA;
        ctx.fillStyle = inFinal ? `rgba(255,${170 + 30 * pulse | 0},80,${(0.34 + 0.2 * pulse) * facing * clamp01(finalT / 0.8)})` : `rgba(${210 + 30 * pulse | 0},${140 + 30 * pulse | 0},${70},${fa * facing})`; ctx.fill();
      }
      if (mapA > 0.05) {
        const dotPx = Math.max(1.3, Rz * 0.00036);
        for (const d of kr.dots) {
          if (d[3] > reveal) continue;
          const p = rot([d[0], d[1], d[2]], lift); const [x, y] = scr(p);
          const front = clamp01(1 - (reveal - d[3]) / 0.35);
          const tw = 0.55 + 0.45 * Math.sin(time * 2.4 + d[4] * 40);
          const a = (0.38 + 0.4 * tw + 0.5 * front) * mapA;
          ctx.fillStyle = front > 0.2 ? `rgba(255,248,225,${a})` : `rgba(255,${205 + 40 * d[4] | 0},${130 + 50 * tw | 0},${a})`;
          ctx.fillRect(x - dotPx / 2, y - dotPx / 2, dotPx * (1 + 0.6 * front), dotPx * (1 + 0.6 * front));
        }
      }
      for (const rv of kr.rings) {
        topPath(rv, lift); ctx.lineJoin = 'round';
        const sa = isKr ? 1 : inFinal ? clamp01(finalT / 0.8) : mapA; if (sa < 0.01) continue;
        ctx.lineWidth = 5; ctx.strokeStyle = inFinal ? `rgba(255,200,110,${0.3 * sa})` : `rgba(255,150,90,${0.16 * (0.4 + mapA) * sa})`; ctx.stroke();
        ctx.lineWidth = 1.5; ctx.strokeStyle = inFinal ? `rgba(255,226,160,${0.95 * sa})` : `rgba(255,236,190,${(0.55 + 0.4 * mapA) * sa})`; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 지구본 시기의 서울 신호(핀이 꽂히기 전)
    const sp = rot(seoul);
    if (koreaMode && !inFinal && sp[2] > 0.05 && globeA > 0.05) {
      const [bx, by] = scr(sp), tip = scr(rot(seoul, 1.14)), pl = 0.5 + 0.5 * Math.sin(time * 3.4);
      ctx.globalAlpha = globeA * clamp01((sp[2] - 0.05) / 0.2);
      ctx.strokeStyle = 'rgba(255,240,215,0.85)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
      const hr = R * 0.04, gg = ctx.createRadialGradient(tip[0], tip[1], hr * 0.3, tip[0], tip[1], hr * (1.6 + pl));
      gg.addColorStop(0, `rgba(255,90,140,${0.4 + 0.4 * pl})`); gg.addColorStop(1, 'rgba(255,90,140,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tip[0], tip[1], hr * (1.6 + pl), 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#ff3d7f'; ctx.beginPath(); ctx.arc(tip[0], tip[1], hr, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(tip[0] - hr * 0.3, tip[1] - hr * 0.35, hr * 0.25, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // v6.9.0 최종 상태: 내 나라 위에 큰 핀이 떨어져 꽂히고(낙하 → 통통), 구면 위로 파문이 퍼지며 이름표가 뜬다
    if (inFinal && sp[2] > 0.08) {
      const lt = finalT, fa = clamp01(lt / 0.4) * clamp01((sp[2] - 0.08) / 0.2);
      let drop = 0; if (lt < 0.7) drop = R * 0.9 * (1 - (lt / 0.7) * (lt / 0.7)); else if (lt < 1.2) drop = R * 0.06 * Math.sin(Math.PI * ((lt - 0.7) / 0.5)) * (1 - (lt - 0.7) / 0.5);
      const [bx, by] = scr(sp), tipP = scr(rot(seoul, 1.2)), hr = R * 0.052, stem = Math.hypot(tipP[0] - bx, tipP[1] - by);
      const tx = bx + (tipP[0] - bx) * 0.5, ty = by - Math.max(stem, R * 0.16) - drop, blink = 0.5 + 0.5 * Math.sin(time * 3.4);
      ctx.globalAlpha = fa;
      if (lt > 0.7) for (let k = 0; k < 3; k++) { // 구면 위 파문 3겹
        const ph = ((lt - 0.7) * 0.55 + k / 3) % 1, rho = 0.8 + 11 * ph;
        ctx.lineWidth = 1.8; ctx.strokeStyle = `rgba(255,205,120,${(1 - ph) * 0.85})`; ctx.beginPath(); let pen = false;
        for (let q = 0; q <= 48; q++) {
          const ang = (q / 48) * 6.2832, pp = rot(vec(Math.max(-89, Math.min(89, sigLL[0] + rho * Math.cos(ang))), sigLL[1] + (rho * Math.sin(ang)) / Math.max(0.2, Math.cos(sigLL[0] * D2R))));
          if (pp[2] < 0.02) { pen = false; continue; }
          const [x, y] = scr(pp); if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
        }
        ctx.stroke();
      }
      ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, R * 0.012); ctx.strokeStyle = 'rgba(255,245,230,0.95)'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty + hr * 0.7); ctx.stroke();
      let gg = ctx.createRadialGradient(tx, ty, hr * 0.3, tx, ty, hr * (2.2 + blink));
      gg.addColorStop(0, `rgba(255,90,90,${0.45 + 0.35 * blink})`); gg.addColorStop(1, 'rgba(255,90,90,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, hr * (2.2 + blink), 0, 6.2832); ctx.fill();
      gg = ctx.createRadialGradient(tx - hr * 0.35, ty - hr * 0.4, hr * 0.1, tx, ty, hr);
      gg.addColorStop(0, '#fff0e6'); gg.addColorStop(0.4, '#ff5a4f'); gg.addColorStop(1, '#a01a10');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, hr, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.arc(tx - hr * 0.32, ty - hr * 0.36, hr * 0.22, 0, 6.2832); ctx.fill();
      const label = opts.finalLabel;
      if (label && lt > 0.9) {
        const fs = Math.max(13, R * 0.078); ctx.font = `800 ${fs}px system-ui, sans-serif`;
        const w = ctx.measureText(label).width + fs * 1.4, h2 = fs * 1.7, lx = tx - w / 2, ly = ty - hr - h2 - 8;
        ctx.globalAlpha = fa * clamp01((lt - 0.9) / 0.4);
        ctx.fillStyle = 'rgba(10,10,28,0.88)'; ctx.strokeStyle = 'rgba(245,205,120,0.95)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx, ly, w, h2, h2 / 2); else ctx.rect(lx, ly, w, h2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, lx + w / 2, ly + h2 / 2 + 0.5);
      }
      ctx.globalAlpha = 1;
    }

    // ───────── 전국 핀 ─────────
    if (koreaMode && zp > 0.4 && kc[2] > 0.05) {
      const showA = clamp01((zp - 0.4) / 0.4), hv = 0.0042 * smooth(clamp01(zp / 0.9));
      const ko = getLang() === 'ko';
      const list = pins.map((p) => ({ p, b: rot(p.v, 1 + hv) })).sort((a, b) => a.b[1] - b.b[1]); // 위(북) → 아래(남): 앞쪽 핀이 위에 그려짐
      for (const { p, b } of list) {
        const lt = tq - p.t0; if (lt < 0 && !reduce) continue;
        const k = reduce ? 5 : lt;
        const sz = p.major ? 1.35 : 1;
        // 낙하(가속) → 착지 → 통통 튐
        let drop = 0;
        if (k < 0.42) drop = 150 * (1 - (k / 0.42) * (k / 0.42));
        else if (k < 0.72) drop = 15 * Math.sin(Math.PI * ((k - 0.42) / 0.3)) * (1 - (k - 0.42) / 0.3);
        const [bx, by] = scr(b);
        const stem = u * 3.3 * sz, hr = u * 0.95 * sz;
        const tx = bx, ty = by - stem - drop, a = showA * clamp01(k / 0.12);
        const blink = 0.5 + 0.5 * Math.sin(time * 3.2 + p.i * 2.1);
        ctx.globalAlpha = a;
        // 바닥 그림자(떨어질수록 작고 흐림)와 파문
        const sh = 1 - clamp01(drop / 150) * 0.7;
        ctx.fillStyle = `rgba(10,4,30,${0.5 * sh})`; ctx.beginPath(); ctx.ellipse(bx, by + 1, u * 1.1 * sz * sh, u * 0.42 * sz * sh, 0, 0, 6.2832); ctx.fill();
        const land = k - 0.42;
        if (land > 0) {
          const ph = land < 1.3 ? land / 1.3 : ((time * 0.45 + p.i * 0.29) % 1);
          const rr = u * (0.8 + 4.6 * ph) * sz * (land < 1.3 ? 1.2 : 0.9);
          ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(255,130,175,${(1 - ph) * (land < 1.3 ? 0.9 : 0.35)})`;
          ctx.beginPath(); ctx.ellipse(bx, by, rr, rr * 0.4, 0, 0, 6.2832); ctx.stroke();
        }
        // 줄기 + 머리
        ctx.lineWidth = Math.max(1.4, u * 0.2 * sz); ctx.strokeStyle = 'rgba(255,240,215,0.92)'; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty + hr * 0.6); ctx.stroke();
        const haloR = hr * (1.6 + 0.9 * blink);
        let gg = ctx.createRadialGradient(tx, ty, hr * 0.3, tx, ty, haloR);
        gg.addColorStop(0, `rgba(255,90,140,${0.28 + 0.4 * blink})`); gg.addColorStop(1, 'rgba(255,90,140,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, haloR, 0, 6.2832); ctx.fill();
        gg = ctx.createRadialGradient(tx - hr * 0.35, ty - hr * 0.4, hr * 0.1, tx, ty, hr);
        gg.addColorStop(0, '#fff0f4'); gg.addColorStop(0.4, blink > 0.45 ? '#ff6a9a' : '#ff3d7f'); gg.addColorStop(1, '#a3103f');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, hr, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(tx - hr * 0.32, ty - hr * 0.36, hr * 0.22, 0, 6.2832); ctx.fill();
        // 이름표(주요 도시, 착지 후)
        if (p.major && land > 0.25) {
          const label = ko ? p.ko : p.en, fs = Math.max(10, u * 1.55); ctx.font = `800 ${fs}px system-ui, sans-serif`;
          const w = ctx.measureText(label).width + fs * 1.0, h2 = fs * 1.5, lx = tx + p.dx * w * 0.6 - w / 2, ly = ty - hr - h2 - 4;
          ctx.globalAlpha = a * clamp01((land - 0.25) / 0.3);
          ctx.fillStyle = 'rgba(14,10,38,0.84)'; ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 1;
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx, ly, w, h2, h2 / 2); else ctx.rect(lx, ly, w, h2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffe3a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, lx + w / 2, ly + h2 / 2 + 0.5);
        }
        ctx.globalAlpha = 1;
      }
    }

    if (!koreaMode && ws) worldPins(ws, time, u);

    // 궤도 링의 앞쪽 절반 + 위성(지구본 시기)
    if (globeA > 0.02) {
      ctx.globalAlpha = globeA;
      ctx.lineCap = 'round';
      strokePath(ring, (p) => p[2] > 0, 'rgba(240,190,100,0.28)', 6, true); strokePath(ring, (p) => p[2] > 0, 'rgba(255,220,150,0.95)', 1.9, true);
      strokePath(ring2, (p) => p[2] > 0, 'rgba(100,150,210,0.24)', 6, true); strokePath(ring2, (p) => p[2] > 0, 'rgba(150,200,240,0.9)', 1.6, true);
      const sat = (pt, col) => { if (!visibleAt(pt)) return; const [x, y] = scrFix(pt), rr = R * 0.085; const sg = ctx.createRadialGradient(x, y, 0, x, y, rr); sg.addColorStop(0, 'rgba(255,255,255,1)'); sg.addColorStop(0.3, col); sg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x, y, rr, 0, 6.2832); ctx.fill(); };
      sat(ringPoint(time * 0.55), 'rgba(255,215,140,0.9)'); sat(ringPointOf(-time * 0.4 + 2, RING2_R, RING2_TILT, RING2_ROLL), 'rgba(120,170,230,0.8)');
      ctx.globalAlpha = 1;
    }
  }

  function frame(now) {
    raf = 0;
    if (!dragging && now - lastDraw < frameGap(cost, touchDev)) { if (running) raf = requestAnimationFrame(frame); return; }
    lastDraw = now;
    if (!dragging && Math.abs(off) > 0.0005) off *= 0.92; else if (!dragging) off = 0;
    if (!dragging && Math.abs(velocity) > 0.0004) { off += velocity * 1.9; velocity *= 0.885; }
    const tw = performance.now(); draw(now);
    // 그리는 데 오래(>24ms) 걸리는 기기는 해상도를 1배로 낮춘다(한 번만, 연속 20프레임 기준)
    cost += ((performance.now() - tw) - cost) * 0.15; // 그리는 시간의 이동 평균 → 느린 기기일수록 간격을 넓힌다
    if (performance.now() - tw > 24) { if (++slow >= 20 && dprCap > 1) { dprCap = 1; slow = 0; resize(); } } else slow = Math.max(0, slow - 1);
    if (running) raf = requestAnimationFrame(frame);
  }
  const start = () => { if (reduce || running || !visible || document.hidden) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
  const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };

  const zoomedNow = () => koreaMode && ((performance.now() - t0) / 1000 % T.LOOP) > T.ZS + 1;
  const down = (e) => { if (zoomedNow()) return; dragging = true; lastX = e.clientX; velocity = 0; canvas.setPointerCapture?.(e.pointerId); canvas.classList.add('grab'); };
  const move = (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX; lastMove = performance.now();
    velocity = -dx / R * 0.9; off += velocity;
    if (reduce || !running) draw(performance.now());
  };
  const up = () => { dragging = false; lastMove = performance.now(); canvas.classList.remove('grab'); };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  const ro = new ResizeObserver(resize); ro.observe(container);
  const io = new IntersectionObserver((es) => { visible = es[0]?.isIntersecting !== false; visible ? start() : stop(); });
  io.observe(container);
  const vis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', vis);

  resize();
  start();
  const api = {
    destroy() { stop(); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis); canvas.remove(); },
    /** 테스트/미리보기용: 연출 시각(초)으로 점프 */
    _seek(sec) { t0 = performance.now() - sec * 1000; draw(performance.now()); },
    /** 테스트용: 모드와 (세계 모드면) 해당 시각의 카메라 경도·꽂힌 핀 수 */
    _info(sec) { if (koreaMode) return { mode: isKr ? 'korea' : 'zoom', pins: pins.length, center: [ZL, ZO], final: (sec ?? (performance.now() - t0) / 1000) >= T.LOOP }; const w = worldState(sec ?? (performance.now() - t0) / 1000); return { mode: 'world', lon: w.lon, shown: w.arr.filter((a) => w.tq >= a).length, first: [stops[0].lat, stops[0].lon] }; },
  };
  container._globe = api; // 테스트용 접근
  return api;
}
