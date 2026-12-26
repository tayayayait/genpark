import fs from "node:fs";
import path from "node:path";

// Load .env.local without extra dependencies
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim();
    }
  }
}

const CLIENT_ID = process.env.NCP_MAPS_CLIENT_ID;
const CLIENT_SECRET = process.env.NCP_MAPS_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Missing NCP_MAPS_CLIENT_ID or NCP_MAPS_CLIENT_SECRET in .env.local");
  process.exit(1);
}

/**
 * Verified official Korean road addresses for snapshot regional clinics across 6 regions.
 * Geocoded via Naver Cloud Platform Maps Geocoding API v2 into exact WGS84 building coordinates.
 */
const VERIFIED_ADDRESS_CATALOG = [
  // Seoul Gangnam
  { region: "seoul-gangnam", names: ["라이브치과병원", "라이브치과병원 서울강남"], address: "서울특별시 강남구 논현로105길 48", detail: "라이브빌딩 1~2층 (역삼동)" },
  { region: "seoul-gangnam", names: ["강남새로치과", "강남새로치과의원"], address: "서울특별시 강남구 강남대로 428", detail: "만이빌딩 7·10층 (역삼동)" },
  { region: "seoul-gangnam", names: ["워싱턴치과교정과치과의원", "워싱턴치과교정과"], address: "서울특별시 서초구 서초대로77길 15", detail: "대경빌딩 2층 (강남역 9번 출구)" },
  { region: "seoul-gangnam", names: ["강남레옹치과", "강남레옹치과의원"], address: "서울특별시 서초구 강남대로 415", detail: "대동빌딩 4층 (강남역 10번 출구)" },
  { region: "seoul-gangnam", names: ["GBC치과의원", "플란치과의원 서울본점", "플란치과"], address: "서울특별시 강남구 도산대로 119", detail: "K타워 15·17층 (신사동)" },
  { region: "seoul-gangnam", names: ["퍼펙트치과 강남역점", "퍼펙트치과의원 강남역점"], address: "서울특별시 강남구 테헤란로4길 5", detail: "해암빌딩 4층 (강남역 1번 출구)" },
  { region: "seoul-gangnam", names: ["하루플란트치과", "하루플란트치과의원"], address: "서울특별시 서초구 강남대로 411", detail: "DS타워 6~10·14층 (강남역 10번 출구)" },
  { region: "seoul-gangnam", names: ["킹콩치과의원", "킹콩치과"], address: "서울특별시 강남구 강남대로 390", detail: "미진프라자 (역삼동)" },
  { region: "seoul-gangnam", names: ["강흥석 치과", "강흥석치과의원"], address: "서울특별시 강남구 도곡로 516", detail: "대치역 3·4번 출구 인근 (대치동)" },
  { region: "seoul-gangnam", names: ["강남미라인치과의원"], address: "서울특별시 강남구 봉은사로 129", detail: "거평타운 지하 1층 (논현동)" },
  { region: "seoul-gangnam", names: ["투데이치과", "투데이치과의원"], address: "서울특별시 강남구 테헤란로 146", detail: "현익빌딩 8층 (역삼동)" },
  { region: "seoul-gangnam", names: ["화이트드림치과의원 강남", "화이트드림치과의원 강남점"], address: "서울특별시 서초구 서초대로77길 17", detail: "BLOCK77 5층 (서초동)" },
  { region: "seoul-gangnam", names: ["더이음치과", "더이음치과의원"], address: "서울특별시 강남구 영동대로 421", detail: "삼탄빌딩 2층 (대치동)" },
  { region: "seoul-gangnam", names: ["보아치과", "보아치과의원"], address: "서울특별시 강남구 테헤란로 107", detail: "메디타워 4층 (역삼동)" },
  { region: "seoul-gangnam", names: ["연세레이치과의원"], address: "서울특별시 강남구 남부순환로 2936", detail: "윈플러스상가 2층 (대치동)" },
  { region: "seoul-gangnam", names: ["강남역 젊어지는치과", "젊어지는치과", "젊어지는치과의원"], address: "서울특별시 서초구 강남대로 405", detail: "통영빌딩 5·9·12층 (강남역 10번 출구)" },
  { region: "seoul-gangnam", names: ["원진치과의원 강남", "원진치과의원"], address: "서울특별시 강남구 강남대로 390", detail: "미진프라자 13층 (역삼동)" },
  { region: "seoul-gangnam", names: ["클레어치과의원"], address: "서울특별시 강남구 선릉로 507", detail: "부일타워 4층 (역삼동)" },

  // Bundang
  { region: "gg-bundang", names: ["연세으뜸치과의원"], address: "경기도 성남시 분당구 백현로101번길 25", detail: "수내프라자 2층 (수내동)" },
  { region: "gg-bundang", names: ["엘치과의원"], address: "경기도 성남시 분당구 성남대로916번길 7", detail: "서일빌딩 104호 (야탑동)" },
  { region: "gg-bundang", names: ["리유치과", "리유치과의원"], address: "경기도 성남시 분당구 성남대로331번길 3-3", detail: "젤존타워3 7층 (정자동)" },
  { region: "gg-bundang", names: ["연세위드치과의원"], address: "경기도 성남시 분당구 서현로210번길 19", detail: "센트로빌딩 4~5층 (서현동)" },
  { region: "gg-bundang", names: ["연세꿈꾸는치과의원 분당점", "연세꿈꾸는치과의원"], address: "경기도 성남시 분당구 정자일로 227", detail: "백궁지엔느 7층 (정자동)" },
  { region: "gg-bundang", names: ["더서울치과", "더서울치과의원"], address: "경기도 성남시 수정구 성남대로 1225", detail: "강원빌딩 2~3층 (태평역 인근)" },
  { region: "gg-bundang", names: ["분당서울대학교병원 치과", "분당서울대학교병원"], address: "경기도 성남시 분당구 구미로173번길 82", detail: "분당서울대학교병원 (구미동)" },

  // Busan Haeundae
  { region: "busan-haeundae", names: ["금강치과", "금강치과의원"], address: "부산광역시 해운대구 좌동순환로 301", detail: "201호 (좌동)" },
  { region: "busan-haeundae", names: ["해운대로치과의원"], address: "부산광역시 해운대구 해운대해변로 335", detail: "CFC빌딩 2~3층 (중동)" },
  { region: "busan-haeundae", names: ["더화이트치과의원"], address: "부산광역시 해운대구 해운대로 632", detail: "깨끗한빌딩 6층 (우동)" },
  { region: "busan-haeundae", names: ["센텀하트치과의원"], address: "부산광역시 해운대구 센텀2로 10", detail: "센텀메디컬센타 202호 (우동)" },
  { region: "busan-haeundae", names: ["뉴욕스마일 치과의원", "뉴욕스마일치과의원"], address: "부산광역시 해운대구 좌동로 88", detail: "울트라타워 9층 (좌동)" },
  { region: "busan-haeundae", names: ["서울하이안치과의원 해운대점", "서울하이안치과의원"], address: "부산광역시 해운대구 해운대로 814", detail: "세종월드프라자 B동 5층 (좌동)" },

  // Daegu Suseong
  { region: "daegu-suseong", names: ["삼성연합치과의원"], address: "대구광역시 수성구 달구벌대로 3204", detail: "형보빌딩 5층 (신매역 인근)" },
  { region: "daegu-suseong", names: ["아이큰숲치과의원"], address: "대구광역시 수성구 달구벌대로 2273", detail: "수성메디칼센터 6층 (수성동4가)" },
  { region: "daegu-suseong", names: ["마카온치과의원"], address: "대구광역시 수성구 달구벌대로 2492", detail: "2층 (범어동)" },
  { region: "daegu-suseong", names: ["수성아이비치과"], address: "대구광역시 수성구 명덕로 422", detail: "엠지뉴턴빌딩 8층 (수성동2가)" },
  { region: "daegu-suseong", names: ["굿티스치과의원"], address: "대구광역시 수성구 달구벌대로 2319-8", detail: "4~6층 (수성동4가)" },
  { region: "daegu-suseong", names: ["라온치과병원"], address: "대구광역시 수성구 동대구로 312", detail: "범어림스타워 8·9·11층 (범어동)" },

  // Daejeon
  { region: "daejeon", names: ["서울브라운치과의원"], address: "대전광역시 서구 둔산로123번길 28", detail: "브라운빌딩 4~5층 (둔산동)" },
  { region: "daejeon", names: ["서울정석치과의원"], address: "대전광역시 유성구 도안대로 511-7", detail: "4층 (상대동)" },
  { region: "daejeon", names: ["원광대학교 대전치과병원"], address: "대전광역시 서구 둔산로 77", detail: "둔산동" },
  { region: "daejeon", names: ["연세올데이치과의원"], address: "대전광역시 유성구 도안대로 512-20", detail: "2~4층 (봉명동)" },
  { region: "daejeon", names: ["의료법인 영훈의료재단 선치과병원", "선치과병원"], address: "대전광역시 중구 목중로 29", detail: "목동" },

  // Jeju
  { region: "jeju", names: ["제주클라인치과의원"], address: "제주특별자치도 제주시 중앙로 543", detail: "3층 (아라일동)" },
  { region: "jeju", names: ["제주아나픈치과의원"], address: "제주특별자치도 제주시 노형로 362", detail: "4층 (노형동)" },
  { region: "jeju", names: ["C&K치과", "서울차앤김치과의원"], address: "제주특별자치도 제주시 중앙로 380", detail: "3층 (이도이동)" },
  { region: "jeju", names: ["제주고운이치과의원"], address: "제주특별자치도 제주시 연삼로 354", detail: "2~3층 (도남동)" },
  { region: "jeju", names: ["루아치과의원"], address: "제주특별자치도 제주시 중앙로 337", detail: "4층 (이도이동)" },
  { region: "jeju", names: ["NYU정치과", "NYU정치과의원"], address: "제주특별자치도 서귀포시 동문로 30-2", detail: "2층 (동홍동)" },
  { region: "jeju", names: ["지예치과의원"], address: "제주특별자치도 제주시 고마로 108", detail: "2층 (일도이동)" },
];

async function geocodeAddress(query) {
  const res = await fetch(
    `https://maps.apigw.ntruss.com/map-geocode/v2/geocode?query=${encodeURIComponent(query)}`,
    {
      headers: {
        "X-NCP-APIGW-API-KEY-ID": CLIENT_ID,
        "X-NCP-APIGW-API-KEY": CLIENT_SECRET,
        Accept: "application/json",
      },
    }
  );
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  const json = await res.json();
  const first = json.addresses?.[0];
  if (!first) return null;
  return {
    lng: Number(Number(first.x).toFixed(6)),
    lat: Number(Number(first.y).toFixed(6)),
    roadAddress: first.roadAddress || query,
    jibunAddress: first.jibunAddress || null,
  };
}

const out = {
  generatedAt: new Date().toISOString(),
  geocoder: "NAVER Cloud Platform Maps Geocoding API v2",
  places: {},
};

let ok = 0;
let fail = 0;

for (const item of VERIFIED_ADDRESS_CATALOG) {
  try {
    const geo = await geocodeAddress(item.address);
    if (!geo) {
      console.warn("NO MATCH:", item.names[0], item.address);
      fail++;
      continue;
    }
    for (const alias of item.names) {
      const key = `${item.region}::${alias.replace(/\s+/g, "").toLowerCase()}`;
      out.places[key] = {
        name: item.names[0],
        region: item.region,
        coords: [geo.lng, geo.lat],
        roadAddress: `${geo.roadAddress}${item.detail ? `, ${item.detail}` : ""}`,
        shortRoadAddress: geo.roadAddress,
        jibunAddress: geo.jibunAddress,
      };
    }
    ok++;
    console.log(`OK [${item.region}] ${item.names[0]} -> (${geo.lng}, ${geo.lat}) ${geo.roadAddress}`);
  } catch (err) {
    console.error("ERR:", item.names[0], err.message);
    fail++;
  }
}

const outPath = path.join(process.cwd(), "data", "verified-places.json");
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), "utf8");
console.log(`\nDONE: ${ok} geocoded, ${fail} failed -> ${outPath}`);
