import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Lock,
  LockOpen,
  RotateCcw,
  Share2,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  ActorAnimation,
  Anatomy3DViewport,
  Hero3DShowcase,
  Simulator3DViewport,
  WaterMode,
} from './components/ThreeScenes';

type StatusTone = 'neutral' | 'safe' | 'danger' | 'success';
type SizeKey = 'S' | 'M' | 'L';

interface SimStatus {
  tone: StatusTone;
  badge: string;
  message: string;
}

const MODE_LABELS: Record<WaterMode, string> = {
  ice: '얼음',
  cold: '냉수',
  purified: '정수',
};

const SIZE_SPECS: Record<
  SizeKey,
  { name: string; dimensions: string; fit: string }
> = {
  S: {
    name: 'S (컴팩트형)',
    dimensions: '140 × 52 × 0.8 mm',
    fit: '비데 리모컨 · 소형 직수정수기 · 미니 월패드',
  },
  M: {
    name: 'M (스탠다드형)',
    dimensions: '210 × 68 × 0.8 mm',
    fit: '얼음·냉온수 정수기 · 공기청정기 상단 터치부',
  },
  L: {
    name: 'L (와이드형)',
    dimensions: '320 × 84 × 0.8 mm',
    fit: '3구 전기레인지/인덕션 · 대형 스마트 월패드',
  },
};

const ANATOMY_LAYERS = [
  {
    id: 1,
    tag: 'LAYER 01 · 상단 쉴드',
    title: '고투명 방탄급 폴리카보네이트(PC) 커버',
    description:
      '스크래치에 강하고 LED 표시창이 100% 선명하게 투과됩니다. 0.8mm 초슬림 두께로 정전기 유입을 물리적으로 차단하면서도 가전 본연의 디자인을 해치지 않습니다.',
    spec: '투과율 99% · BPA-Free 친환경 소재',
  },
  {
    id: 2,
    tag: 'LAYER 02 · 오토 힌지',
    title: '1.5초 오토 리턴 마그네틱 힌지',
    description:
      '성인이 손가락으로 살짝 밀어 올리면 90°까지 부드럽게 열리고, 손을 떼면 내장 댐퍼가 1.5초 만에 조용히 닫혀 마그네틱으로 자동 잠금됩니다.',
    spec: '50,000회 개폐 내구성 테스트 완료',
  },
  {
    id: 3,
    tag: 'LAYER 03 · 부착 패드',
    title: '논슬립 실리콘 나노 겔 패드',
    description:
      '가전 표면에 끈적임이나 자국을 전혀 남기지 않고 10kg 하중에도 단단히 고정됩니다. 물로 씻어 건조하면 접착력이 복원되어 위치를 옮겨 재부착할 수 있습니다.',
    spec: '무타공 · 잔여물 0% · 물세척 재사용',
  },
];

const FAQ_ITEMS = [
  {
    question: 'LED 터치 버튼 불빛이 잘 보이나요?',
    answer:
      '네, 광학용 고투명 방탄급 폴리카보네이트(PC) 소재를 사용해 빛 투과율이 매우 높습니다. 어두운 주방이나 거실에서도 얼음·냉수·정수 LED 아이콘과 온도 숫자가 100% 선명하게 보입니다.',
  },
  {
    question: '떼어낼 때 정수기에 자국이 남지 않나요?',
    answer:
      '일반 양면테이프가 아닌 논슬립 실리콘 나노 겔 패드를 적용해, 제거 시 끈적임이나 접착 잔여물이 전혀 남지 않습니다. 렌탈 정수기나 신축 인덕션에도 안심하고 부착할 수 있습니다.',
  },
  {
    question: '힘이 센 고양이도 열 수 있나요?',
    answer:
      '고양이 발바닥은 위에서 아래로 누르거나 스치는 동작이 대부분이며, 하단 립을 손가락 끝으로 들어 올리는 개폐 구조는 젤리 발바닥으로 열기 어렵습니다. 또한 마그네틱 하단 잠금이 약한 흔들림을 잡아줍니다.',
  },
];

function BeforeComparisonSVG() {
  return (
    <svg viewBox="0 0 360 190" className="w-full h-auto rounded-xl bg-white border border-red-200/70" aria-hidden="true">
      <rect x="46" y="24" width="210" height="72" rx="12" fill="#1F2937" />
      <rect x="58" y="36" width="42" height="48" rx="8" fill="#374151" />
      <text x="79" y="64" textAnchor="middle" fill="#9CA3AF" fontSize="10" fontWeight="600">얼음</text>
      <rect x="108" y="36" width="42" height="48" rx="8" fill="#374151" />
      <text x="129" y="64" textAnchor="middle" fill="#9CA3AF" fontSize="10" fontWeight="600">냉수</text>
      <rect x="158" y="36" width="42" height="48" rx="8" fill="#374151" />
      <text x="179" y="64" textAnchor="middle" fill="#9CA3AF" fontSize="10" fontWeight="600">정수</text>
      <rect x="208" y="36" width="38" height="48" rx="8" fill="#EF4444" />
      <text x="227" y="64" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">출수</text>

      <circle cx="227" cy="60" r="26" stroke="#EF4444" strokeWidth="2" strokeDasharray="4 3" fill="none" />

      <g transform="translate(212, 6) rotate(14)">
        <ellipse cx="22" cy="34" rx="15" ry="17" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.5" />
        <ellipse cx="10" cy="17" rx="4.5" ry="6" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.3" />
        <ellipse cx="22" cy="13" rx="4.5" ry="6" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.3" />
        <ellipse cx="34" cy="17" rx="4.5" ry="6" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.3" />
        <ellipse cx="10" cy="18" rx="2.2" ry="3" fill="#FDA4AF" />
        <ellipse cx="22" cy="14" rx="2.2" ry="3" fill="#FDA4AF" />
        <ellipse cx="34" cy="18" rx="2.2" ry="3" fill="#FDA4AF" />
        <circle cx="22" cy="34" r="6" fill="#FDA4AF" />
      </g>

      <path d="M222 96C222 118 220 138 218 158" stroke="#38BDF8" strokeWidth="8" strokeLinecap="round" opacity="0.85" />
      <path d="M128 164C108 156 124 146 164 146C204 146 276 144 294 158C310 170 286 178 230 178C178 178 144 171 128 164Z" fill="#38BDF8" fillOpacity="0.35" stroke="#0284C7" strokeWidth="1.2" strokeOpacity="0.45" />
      <rect x="176" y="152" width="11" height="11" rx="2" transform="rotate(14 176 152)" fill="#FFFFFF" stroke="#7DD3FC" />
      <rect x="242" y="155" width="12" height="12" rx="2" transform="rotate(-18 242 155)" fill="#E0F2FE" stroke="#7DD3FC" />

      <rect x="20" y="114" width="118" height="28" rx="8" fill="#FEF2F2" stroke="#FCA5A5" />
      <text x="79" y="132" textAnchor="middle" fill="#DC2626" fontSize="10.5" fontWeight="700">
        정전식 오인식 발생!
      </text>
    </svg>
  );
}

function AfterComparisonSVG() {
  return (
    <svg viewBox="0 0 360 190" className="w-full h-auto rounded-xl bg-white border border-blue-200/80" aria-hidden="true">
      <rect x="46" y="34" width="210" height="72" rx="12" fill="#18181B" />
      <rect x="58" y="46" width="42" height="48" rx="8" fill="#FFFFFF" fillOpacity="0.08" />
      <text x="79" y="74" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontWeight="600">얼음</text>
      <rect x="108" y="46" width="42" height="48" rx="8" fill="#FFFFFF" fillOpacity="0.08" />
      <text x="129" y="74" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontWeight="600">냉수</text>
      <rect x="158" y="46" width="42" height="48" rx="8" fill="#FFFFFF" fillOpacity="0.08" />
      <text x="179" y="74" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontWeight="600">정수</text>
      <rect x="208" y="46" width="38" height="48" rx="8" fill="#2563EB" fillOpacity="0.7" />
      <text x="227" y="74" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">출수</text>

      <rect x="40" y="28" width="222" height="84" rx="14" fill="#DBEAFE" fillOpacity="0.28" stroke="#2563EB" strokeWidth="2" />
      <polygon points="62,30 100,30 74,110 48,110" fill="#FFFFFF" fillOpacity="0.35" />

      <path d="M214 26C228 16 248 16 264 26" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M260 20L266 27L257 29" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />

      <g transform="translate(226, 2) rotate(22)">
        <ellipse cx="22" cy="34" rx="15" ry="17" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.5" />
        <ellipse cx="10" cy="17" rx="4.5" ry="6" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.3" />
        <ellipse cx="22" cy="13" rx="4.5" ry="6" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.3" />
        <ellipse cx="34" cy="17" rx="4.5" ry="6" fill="#F4EDE4" stroke="#D6C9B8" strokeWidth="1.3" />
        <ellipse cx="10" cy="18" rx="2.2" ry="3" fill="#FDA4AF" />
        <ellipse cx="22" cy="14" rx="2.2" ry="3" fill="#FDA4AF" />
        <ellipse cx="34" cy="18" rx="2.2" ry="3" fill="#FDA4AF" />
        <circle cx="22" cy="34" r="6" fill="#FDA4AF" />
      </g>

      <g transform="translate(274, 108)">
        <path d="M26 4L44 11V24C44 35.5 36.2 44.8 26 48C15.8 44.8 8 35.5 8 24V11L26 4Z" fill="#2563EB" />
        <path d="M18.5 26L23.5 31L33.5 20" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      <rect x="44" y="138" width="214" height="28" rx="8" fill="#EFF6FF" stroke="#BFDBFE" />
      <text x="151" y="156" textAnchor="middle" fill="#1D4ED8" fontSize="10.5" fontWeight="700">
        정전기 차단 완료 · 오작동 0% 유지
      </text>
    </svg>
  );
}

function UseCasePurifierSVG() {
  return (
    <svg viewBox="0 0 220 130" className="w-full h-auto rounded-xl bg-[#F8F9FA] border border-neutral-200/80" aria-hidden="true">
      <rect x="64" y="14" width="92" height="104" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="74" y="24" width="72" height="26" rx="6" fill="#18181B" />
      <rect x="71" y="21" width="78" height="32" rx="8" fill="#93C5FD" fillOpacity="0.25" stroke="#2563EB" strokeWidth="1.5" />
      <circle cx="88" cy="37" r="4" fill="#7DD3FC" />
      <circle cx="104" cy="37" r="4" fill="#60A5FA" />
      <circle cx="120" cy="37" r="4" fill="#34D399" />
      <circle cx="134" cy="37" r="4" fill="#2563EB" />
      <rect x="88" y="60" width="44" height="46" rx="8" fill="#F1F5F9" />
      <rect x="104" y="60" width="12" height="8" rx="2" fill="#94A3B8" />
      <rect x="100" y="82" width="20" height="20" rx="4" fill="#BAE6FD" fillOpacity="0.7" stroke="#94A3B8" />
    </svg>
  );
}

function UseCaseInductionSVG() {
  return (
    <svg viewBox="0 0 220 130" className="w-full h-auto rounded-xl bg-[#F8F9FA] border border-neutral-200/80" aria-hidden="true">
      <rect x="28" y="20" width="164" height="90" rx="12" fill="#18181B" stroke="#3F3F46" strokeWidth="1.5" />
      <circle cx="72" cy="54" r="22" stroke="#52525B" strokeWidth="2" />
      <circle cx="72" cy="54" r="10" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="3 2" />
      <circle cx="148" cy="54" r="22" stroke="#52525B" strokeWidth="2" />
      <circle cx="148" cy="54" r="10" stroke="#52525B" strokeWidth="1.5" />
      <rect x="52" y="88" width="116" height="14" rx="4" fill="#27272A" />
      <circle cx="74" cy="95" r="2.5" fill="#EF4444" />
      <circle cx="96" cy="95" r="2.5" fill="#94A3B8" />
      <circle cx="118" cy="95" r="2.5" fill="#94A3B8" />
      <circle cx="140" cy="95" r="2.5" fill="#94A3B8" />
      <rect x="46" y="84" width="128" height="22" rx="6" fill="#93C5FD" fillOpacity="0.25" stroke="#2563EB" strokeWidth="1.5" />
    </svg>
  );
}

function UseCaseBidetSVG() {
  return (
    <svg viewBox="0 0 220 130" className="w-full h-auto rounded-xl bg-[#F8F9FA] border border-neutral-200/80" aria-hidden="true">
      <rect x="34" y="34" width="70" height="62" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="42" y="44" width="54" height="32" rx="6" fill="#1E293B" />
      <rect x="39" y="41" width="60" height="38" rx="8" fill="#93C5FD" fillOpacity="0.28" stroke="#2563EB" strokeWidth="1.5" />
      <circle cx="54" cy="60" r="4" fill="#38BDF8" />
      <circle cx="69" cy="60" r="4" fill="#60A5FA" />
      <circle cx="84" cy="60" r="4" fill="#34D399" />

      <rect x="122" y="20" width="66" height="90" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <circle cx="155" cy="50" r="18" fill="#F1F5F9" stroke="#CBD5E1" />
      <circle cx="155" cy="50" r="10" fill="#18181B" />
      <circle cx="155" cy="50" r="13" fill="#93C5FD" fillOpacity="0.25" stroke="#2563EB" strokeWidth="1.5" />
      <line x1="136" y1="84" x2="174" y2="84" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
      <line x1="136" y1="92" x2="174" y2="92" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function App() {
  const [activeLayer, setActiveLayer] = useState<number>(1);
  const [selectedSize, setSelectedSize] = useState<SizeKey>('M');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Simulator State
  const [shieldInstalled, setShieldInstalled] = useState<boolean>(true);
  const [shieldOpen, setShieldOpen] = useState<boolean>(false);
  const [activeMode, setActiveMode] = useState<WaterMode>('ice');
  const [actorAnim, setActorAnim] = useState<ActorAnimation>('none');
  const [isDispensingClean, setIsDispensingClean] = useState<boolean>(false);
  const [floorSpilled, setFloorSpilled] = useState<boolean>(false);
  const [cupFillLevel, setCupFillLevel] = useState<number>(35);
  const [autoCloseCountdown, setAutoCloseCountdown] = useState<number | null>(null);

  const [defendedCount, setDefendedCount] = useState<number>(0);
  const [cleanDispenseCount, setCleanDispenseCount] = useState<number>(0);
  const [spillCount, setSpillCount] = useState<number>(0);

  const [status, setStatus] = useState<SimStatus>({
    tone: 'safe',
    badge: 'SAFE LOCK 0 장착됨',
    message: '3D 보호 커버가 닫혀 있어 반려묘의 발바닥 터치로부터 안전하게 보호되고 있습니다.',
  });

  const [toastVisible, setToastVisible] = useState<boolean>(false);

  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearScheduledTimers();
    };
  }, []);

  const scheduleTimer = (fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  };

  const handleToggleInstalled = (nextState: boolean) => {
    clearScheduledTimers();
    setShieldInstalled(nextState);
    setShieldOpen(false);
    setActorAnim('none');
    setIsDispensingClean(false);
    setAutoCloseCountdown(null);

    if (nextState) {
      setFloorSpilled(false);
      setStatus({
        tone: 'safe',
        badge: 'SAFE LOCK 0 장착 완료',
        message: '0.8mm 초슬림 마그네틱 쉴드가 장착되었습니다. 이제 고양이 발바닥 터치를 테스트해보세요.',
      });
    } else {
      setStatus({
        tone: 'neutral',
        badge: 'SAFE LOCK 0 미장착',
        message: '보호 커버가 해제되어 터치 패널이 외부 접촉에 그대로 노출된 상태입니다.',
      });
    }
  };

  const triggerCatSimulation = () => {
    clearScheduledTimers();
    setIsDispensingClean(false);
    setAutoCloseCountdown(null);
    setShieldOpen(false);

    if (!shieldInstalled) {
      setActiveMode('ice');
      setActorAnim('cat-spill');
      setFloorSpilled(true);
      setSpillCount((c) => c + 1);
      setStatus({
        tone: 'danger',
        badge: '오작동 발생',
        message: '🚨 오작동 발생! 고양이가 [얼음/출수] 버튼을 눌러 바닥이 물바다가 되었습니다.',
      });

      scheduleTimer(() => setActorAnim('none'), 1200);
    } else {
      setActorAnim('cat-blocked');
      setFloorSpilled(false);
      setDefendedCount((c) => c + 1);
      setStatus({
        tone: 'safe',
        badge: '차단 완료 · 오작동 0%',
        message: '🛡️ 차단 완료! SAFE LOCK 0가 고양이 발바닥 접촉을 완벽히 방어했습니다. (오작동 0%)',
      });

      scheduleTimer(() => setActorAnim('none'), 1150);
    }
  };

  const triggerHumanSimulation = () => {
    clearScheduledTimers();
    setFloorSpilled(false);

    if (shieldInstalled) {
      setShieldOpen(true);
      setActorAnim('human-dispense');

      scheduleTimer(() => {
        setIsDispensingClean(true);
        setCupFillLevel((prev) => (prev >= 85 ? 45 : prev + 20));
        setCleanDispenseCount((c) => c + 1);
        setAutoCloseCountdown(2);
        setStatus({
          tone: 'success',
          badge: '정상 작동 · 자동 복귀 진행',
          message: '✅ 정상 작동! 커버가 부드럽게 열리고 출수 후 자동 잠금되었습니다.',
        });
      }, 320);

      scheduleTimer(() => {
        setAutoCloseCountdown(1);
      }, 1300);

      scheduleTimer(() => {
        setIsDispensingClean(false);
        setActorAnim('none');
      }, 1650);

      scheduleTimer(() => {
        setShieldOpen(false);
        setAutoCloseCountdown(null);
      }, 2300);
    } else {
      setActorAnim('human-dispense');
      scheduleTimer(() => {
        setIsDispensingClean(true);
        setCupFillLevel((prev) => (prev >= 85 ? 45 : prev + 20));
        setCleanDispenseCount((c) => c + 1);
        setStatus({
          tone: 'success',
          badge: '일반 출수 완료',
          message: `✅ [${MODE_LABELS[activeMode]}] 출수 완료! 단, 현재 SAFE LOCK 0 미장착 상태로 반려묘 오작동 위험이 남아 있습니다.`,
        });
      }, 280);

      scheduleTimer(() => {
        setIsDispensingClean(false);
        setActorAnim('none');
      }, 1600);
    }
  };

  const handlePanelButtonClick = (action: WaterMode | 'dispense') => {
    if (shieldInstalled && !shieldOpen) {
      setActorAnim('cat-blocked');
      setStatus({
        tone: 'safe',
        badge: '물리 커버 잠금 상태',
        message: '🛡️ SAFE LOCK 0가 닫혀 있어 직접 터치가 차단되었습니다. [커버 수동 열기] 또는 [집사 손가락 터치 테스트]를 눌러보세요.',
      });
      scheduleTimer(() => setActorAnim('none'), 750);
      return;
    }

    if (action === 'dispense') {
      clearScheduledTimers();
      setFloorSpilled(false);
      setIsDispensingClean(true);
      setCupFillLevel((prev) => (prev >= 85 ? 45 : prev + 20));
      setCleanDispenseCount((c) => c + 1);
      setStatus({
        tone: 'success',
        badge: '수동 출수 완료',
        message: `✅ [${MODE_LABELS[activeMode]}] 출수가 3D 정수기에서 정상 실행되었습니다.`,
      });
      scheduleTimer(() => setIsDispensingClean(false), 1400);
    } else {
      setActiveMode(action);
      setStatus({
        tone: 'neutral',
        badge: `모드 변경: ${MODE_LABELS[action]}`,
        message: `정수기 모드가 [${MODE_LABELS[action]}]으로 선택되었습니다.`,
      });
    }
  };

  const handleResetSimulator = () => {
    clearScheduledTimers();
    setShieldOpen(false);
    setActorAnim('none');
    setIsDispensingClean(false);
    setFloorSpilled(false);
    setCupFillLevel(35);
    setAutoCloseCountdown(null);
    setDefendedCount(0);
    setCleanDispenseCount(0);
    setSpillCount(0);
    setStatus(
      shieldInstalled
        ? {
            tone: 'safe',
            badge: '시뮬레이터 초기화됨',
            message: '초기화되었습니다. SAFE LOCK 0 장착 상태에서 3D 시뮬레이션을 다시 진행할 수 있습니다.',
          }
        : {
            tone: 'neutral',
            badge: '시뮬레이터 초기화됨',
            message: '초기화되었습니다. 현재 SAFE LOCK 0 미장착 상태입니다.',
          }
    );
  };

  const handleShareLink = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const tempInput = document.createElement('input');
        tempInput.value = shareUrl;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
    } catch {
      // Show toast confirmation cleanly
    }
    setToastVisible(true);
    window.setTimeout(() => setToastVisible(false), 3200);
  };

  const scrollToSimulator = () => {
    const el = document.getElementById('simulator');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A]">
      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-40 border-b border-neutral-200/80 bg-[#F8F9FA]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight text-[#1A1A1A] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB]"
          >
            SAFE LOCK 0
          </a>

          <nav aria-label="주요 섹션 이동" className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600">
            <a
              href="#before-after"
              className="hover:text-[#1A1A1A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              비교하기
            </a>
            <a
              href="#anatomy"
              className="hover:text-[#1A1A1A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              3D 분해 구조
            </a>
            <a
              href="#simulator"
              className="hover:text-[#1A1A1A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              3D 시뮬레이터
            </a>
            <a
              href="#specs-faq"
              className="hover:text-[#1A1A1A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              사양·FAQ
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={scrollToSimulator}
              className="rounded-xl bg-[#1A1A1A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer"
            >
              실시간 3D 테스트
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* 1. Hero Section with Live 3D Product Showcase */}
        <section className="mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-6 md:pt-16 md:pb-24 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <p className="text-sm font-bold tracking-tight text-[#2563EB]">
                반려묘 가전 오작동 0% 스마트 솔루션
              </p>

              <h1 className="mt-4 text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight text-[#1A1A1A]">
                고양이의 호기심은 지키고,
                <br />
                거실의 물바다는 막아줍니다.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-neutral-600 sm:text-lg">
                터치식 얼음정수기·인덕션 전용 초슬림 스마트 물리 커버 &amp; 이중 잠금 시스템.
                360° 인터랙티브 3D 모델과 실시간 시뮬레이터로 0.8mm 보호 구조를 직접 확인해보세요.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={scrollToSimulator}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>실시간 터치 차단 테스트 해보기</span>
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-neutral-200/80 pt-5 text-xs text-neutral-500">
                <span>친환경 BPA-Free 방탄급 PC</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">0.8mm 초슬림</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">1.5초 오토 리턴 잠금</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <Hero3DShowcase />
            </div>
          </div>
        </section>

        {/* 2. Section: "왜 SAFE LOCK 0가 필요할까요?" (Before & After Comparison) */}
        <section id="before-after" className="border-t border-neutral-200/80 bg-white py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-bold text-[#2563EB]">Before &amp; After</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1A1A1A] sm:text-3xl">
                왜 SAFE LOCK 0가 필요할까요?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-neutral-600 sm:text-base">
                소프트웨어 잠금 버튼을 3초간 눌러두어도 고양이가 버튼 위에 올라앉으면 잠금이 풀려버립니다.
                가장 확실한 해법은 물리적인 분리입니다.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <article className="flex flex-col justify-between rounded-3xl border border-red-200/80 bg-red-50/35 p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold tracking-wide text-[#EF4444]">
                      BEFORE · 기존 터치 가전
                    </span>
                    <AlertTriangle className="h-5 w-5 text-[#EF4444] shrink-0" />
                  </div>
                  <h3 className="mt-2 text-xl font-bold text-[#1A1A1A]">
                    무방비로 노출된 정전식 터치 패널
                  </h3>

                  <div className="mt-5">
                    <BeforeComparisonSVG />
                  </div>

                  <p className="mt-5 text-sm leading-relaxed text-neutral-700">
                    고양이 발바닥의 미세한 수분과 체온만 스쳐도 즉시 반응하는 정전식 센서 때문에
                    외출한 사이 물과 얼음이 쏟아지거나 인덕션 전원이 켜지는 아찔한 사고가 발생합니다.
                  </p>
                </div>

                <div className="mt-6 border-t border-red-200/70 pt-4 text-xs font-semibold text-[#DC2626]">
                  순간의 호기심으로 인한 물바다, 화상(인덕션) 위험, 전기 누전 걱정
                </div>
              </article>

              <article className="flex flex-col justify-between rounded-3xl border border-blue-200/90 bg-blue-50/35 p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold tracking-wide text-[#2563EB]">
                      AFTER · SAFE LOCK 0 장착
                    </span>
                    <ShieldCheck className="h-5 w-5 text-[#2563EB] shrink-0" />
                  </div>
                  <h3 className="mt-2 text-xl font-bold text-[#1A1A1A]">
                    0.8mm 투명 물리 쉴드로 완벽한 이중 방어
                  </h3>

                  <div className="mt-5">
                    <AfterComparisonSVG />
                  </div>

                  <p className="mt-5 text-sm leading-relaxed text-neutral-700">
                    투명 폴리카보네이트 커버가 터치 패널과 고양이 발바닥 사이에 물리적 공기층을 형성합니다.
                    고양이가 아무리 밟고 긁어도 정전기가 전달되지 않으며, 집사는 1초 만에 열어 바로 사용합니다.
                  </p>
                </div>

                <div className="mt-6 border-t border-blue-200/70 pt-4 text-xs font-semibold text-[#1D4ED8]">
                  터치 오작동 원천 차단, 인테리어는 그대로, 집사는 1초 만에 원터치 개폐
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 3. Section: "3중 레이어 구조 & 핵심 기술" (3D Exploded-View Diagram) */}
        <section id="anatomy" className="border-t border-neutral-200/80 bg-[#F8F9FA] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-bold text-[#2563EB]">3중 레이어 구조 &amp; 핵심 기술</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1A1A1A] sm:text-3xl">
                단 0.8mm 안에 담긴 3D 정밀 기구 설계
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-neutral-600 sm:text-base">
                3D 분해도를 회전하거나 슬라이더로 간격을 조절하고, 각 레이어를 클릭해 3중 보호 구조를 살펴보세요.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <Anatomy3DViewport activeLayer={activeLayer} onSelectLayer={setActiveLayer} />
              </div>

              <div className="space-y-4 lg:col-span-6">
                {ANATOMY_LAYERS.map((layer) => {
                  const isActive = activeLayer === layer.id;
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => setActiveLayer(layer.id)}
                      className={`w-full rounded-2xl border p-6 text-left transition-all cursor-pointer ${
                        isActive
                          ? 'border-[#2563EB] bg-white shadow-sm ring-1 ring-[#2563EB]/20'
                          : 'border-neutral-200/90 bg-white/70 hover:border-neutral-300 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono-tabular text-xs font-bold ${
                            isActive ? 'text-[#2563EB]' : 'text-neutral-500'
                          }`}
                        >
                          {layer.tag}
                        </span>
                        <span className="text-xs font-medium text-neutral-500">{layer.spec}</span>
                      </div>
                      <h3 className="mt-2 text-lg font-bold text-[#1A1A1A]">{layer.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                        {layer.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Section: "어디든 3초 만에 톡! 다양한 가전 호환" (Visual Use-Case Gallery) */}
        <section id="use-cases" className="border-t border-neutral-200/80 bg-white py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-bold text-[#2563EB]">폭넓은 가전 호환성</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1A1A1A] sm:text-3xl">
                어디든 3초 만에 톡! 다양한 가전 호환
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-neutral-600 sm:text-base">
                평평하거나 완만한 곡면의 터치 패널이라면 별도 공구 없이 3초 만에 부착하여 바로 보호할 수 있습니다.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              <article className="rounded-2xl border border-neutral-200/90 bg-[#F8F9FA] p-6">
                <UseCasePurifierSVG />
                <div className="mt-5">
                  <span className="font-mono-tabular text-xs font-bold text-[#2563EB]">CASE 01</span>
                  <h3 className="mt-1.5 text-lg font-bold text-[#1A1A1A]">얼음·냉온수 정수기</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                    고양이들이 물 소리에 호기심을 갖고 가장 많이 건드리는 물·얼음 출수 버튼의 오작동을 100% 방지합니다.
                  </p>
                </div>
              </article>

              <article className="rounded-2xl border border-neutral-200/90 bg-[#F8F9FA] p-6">
                <UseCaseInductionSVG />
                <div className="mt-5">
                  <span className="font-mono-tabular text-xs font-bold text-[#EF4444]">CASE 02</span>
                  <h3 className="mt-1.5 text-lg font-bold text-[#1A1A1A]">전기레인지 &amp; 인덕션</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                    싱크대 상판을 산책하는 고양이 발바닥이 전원·화력 버튼을 눌러 발생하는 주방 화재 위험을 사전에 차단합니다.
                  </p>
                </div>
              </article>

              <article className="rounded-2xl border border-neutral-200/90 bg-[#F8F9FA] p-6">
                <UseCaseBidetSVG />
                <div className="mt-5">
                  <span className="font-mono-tabular text-xs font-bold text-[#2563EB]">CASE 03</span>
                  <h3 className="mt-1.5 text-lg font-bold text-[#1A1A1A]">비데 리모컨 &amp; 공기청정기</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                    욕실 비데 물 분사 버튼이나 거실 공기청정기 상단 터치 패널의 예상치 못한 눌림 사고를 말끔히 예방합니다.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 5. 3D Interactive Simulator ("SAFE LOCK 0 실시간 작동 시뮬레이터") */}
        <section id="simulator" className="border-t border-neutral-200/80 bg-[#F8F9FA] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-sm font-bold text-[#2563EB]">실시간 3D 인터랙티브 데모</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1A1A1A] sm:text-3xl">
                  SAFE LOCK 0 실시간 작동 시뮬레이터
                </h2>
                <p className="mt-2 text-sm text-neutral-600 sm:text-base">
                  장착 상태를 전환한 뒤, 3D 패널을 직접 클릭하거나 고양이·집사 터치 테스트를 실행해보세요.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetSimulator}
                className="inline-flex items-center gap-1.5 self-start rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-neutral-400 hover:text-[#1A1A1A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>시뮬레이션 초기화</span>
              </button>
            </div>

            <div className="mt-8 rounded-3xl border border-neutral-200/90 bg-white p-5 sm:p-8 shadow-sm">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
                {/* Left Column: Controls & Counters */}
                <div className="flex flex-col justify-between gap-6 lg:col-span-5">
                  <div className="space-y-6">
                    {/* Prominent Toggle Switch */}
                    <div className="rounded-2xl border border-neutral-200/90 bg-[#F8F9FA] p-5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-bold text-[#1A1A1A]">
                          SAFE LOCK 0 장착 상태
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                            shieldInstalled ? 'text-[#2563EB]' : 'text-[#EF4444]'
                          }`}
                        >
                          {shieldInstalled ? (
                            <>
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              <span>장착됨 (ON)</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5 shrink-0" />
                              <span>미장착 (OFF)</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div
                        role="group"
                        aria-label="SAFE LOCK 0 장착 상태 선택"
                        className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-neutral-200/75 p-1"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleInstalled(false)}
                          className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer ${
                            !shieldInstalled
                              ? 'bg-white text-[#EF4444] shadow-sm'
                              : 'text-neutral-600 hover:text-[#1A1A1A]'
                          }`}
                        >
                          미장착 OFF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleInstalled(true)}
                          className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer ${
                            shieldInstalled
                              ? 'bg-[#2563EB] text-white shadow-sm'
                              : 'text-neutral-600 hover:text-[#1A1A1A]'
                          }`}
                        >
                          장착됨 ON
                        </button>
                      </div>
                    </div>

                    {/* Two Test Trigger Buttons */}
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-neutral-500">
                        3D 터치 시나리오 테스트 실행
                      </p>

                      <button
                        type="button"
                        onClick={triggerCatSimulation}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] cursor-pointer ${
                          shieldInstalled
                            ? 'border-[#2563EB]/30 bg-[#2563EB]/[0.04] hover:border-[#2563EB] hover:bg-[#2563EB]/[0.08]'
                            : 'border-[#EF4444]/40 bg-[#EF4444]/[0.04] hover:border-[#EF4444] hover:bg-[#EF4444]/[0.08]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#1A1A1A] whitespace-nowrap">
                            🐱 고양이 발바닥 터치 테스트
                          </div>
                          <div className="mt-1 text-xs text-neutral-600">
                            {shieldInstalled
                              ? '3D 물리 쉴드가 발바닥 터치를 튕겨내는지 확인합니다.'
                              : '미장착 상태에서 물바다·얼음 쏟아짐을 확인합니다.'}
                          </div>
                        </div>
                        <span
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                            shieldInstalled
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#EF4444] text-white'
                          }`}
                        >
                          테스트
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={triggerHumanSimulation}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-[#F8F9FA] px-4 py-4 text-left transition-all hover:border-[#1A1A1A]/40 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#1A1A1A] whitespace-nowrap">
                            🧑 집사 손가락 터치 테스트
                          </div>
                          <div className="mt-1 text-xs text-neutral-600">
                            {shieldInstalled
                              ? '3D 커버를 들어 올려 출수한 뒤 2초 후 자동 잠금됩니다.'
                              : '커버 없이 직접 터치하여 물을 출수합니다.'}
                          </div>
                        </div>
                        <span className="rounded-lg bg-[#1A1A1A] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0">
                          실행
                        </span>
                      </button>
                    </div>

                    {/* Quick Manual Cover & Cleanup Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      {shieldInstalled && (
                        <button
                          type="button"
                          onClick={() => setShieldOpen((o) => !o)}
                          className="rounded-xl border border-neutral-200 bg-[#F8F9FA] px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:border-[#2563EB]/40 hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {shieldOpen ? '3D 커버 수동 닫기' : '3D 커버 수동 열기'}
                        </button>
                      )}
                      {floorSpilled && (
                        <button
                          type="button"
                          onClick={() => setFloorSpilled(false)}
                          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          바닥 물기 닦기
                        </button>
                      )}
                      {autoCloseCountdown !== null && (
                        <span className="font-mono-tabular text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                          {autoCloseCountdown}초 후 자동 잠금...
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Live Counters */}
                  <div className="rounded-2xl border border-neutral-200/90 bg-[#F8F9FA] p-5">
                    <div className="flex items-center justify-between border-b border-neutral-200/80 pb-3 text-xs text-neutral-500">
                      <span className="font-semibold text-[#1A1A1A]">누적 방어 및 작동 기록</span>
                      <span className="font-mono-tabular">실시간 카운트</span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-3">
                      <div className="rounded-xl border border-neutral-200/70 bg-white p-3">
                        <div className="text-[11px] font-medium text-neutral-500">방어한 물바다</div>
                        <div className="mt-1 font-mono-tabular text-xl font-bold text-[#2563EB]">
                          {defendedCount}회
                        </div>
                      </div>
                      <div className="rounded-xl border border-neutral-200/70 bg-white p-3">
                        <div className="text-[11px] font-medium text-neutral-500">정상 출수</div>
                        <div className="mt-1 font-mono-tabular text-xl font-bold text-[#1A1A1A]">
                          {cleanDispenseCount}회
                        </div>
                      </div>
                      <div className="rounded-xl border border-neutral-200/70 bg-white p-3">
                        <div className="text-[11px] font-medium text-neutral-500">물바다 사고</div>
                        <div
                          className={`mt-1 font-mono-tabular text-xl font-bold ${
                            spillCount > 0 ? 'text-[#EF4444]' : 'text-neutral-400'
                          }`}
                        >
                          {spillCount}회
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: 3D Interactive Purifier Simulator + Status Banner */}
                <div className="flex flex-col justify-between gap-4 lg:col-span-7">
                  <Simulator3DViewport
                    shieldInstalled={shieldInstalled}
                    shieldOpen={shieldOpen}
                    activeMode={activeMode}
                    actorAnim={actorAnim}
                    isDispensingClean={isDispensingClean}
                    floorSpilled={floorSpilled}
                    cupFillLevel={cupFillLevel}
                    isDanger={status.tone === 'danger'}
                    onPanelButtonClick={handlePanelButtonClick}
                  />

                  <div
                    role="status"
                    aria-live="polite"
                    className={`flex items-start gap-3 rounded-2xl border p-4 sm:p-5 transition-colors ${
                      status.tone === 'danger'
                        ? 'border-[#EF4444]/40 bg-[#EF4444]/[0.07] text-[#991B1B]'
                        : status.tone === 'safe'
                        ? 'border-[#2563EB]/30 bg-[#2563EB]/[0.06] text-[#1E3A8A]'
                        : status.tone === 'success'
                        ? 'border-emerald-500/35 bg-emerald-500/[0.07] text-emerald-950'
                        : 'border-neutral-200 bg-[#F8F9FA] text-[#1A1A1A]'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {status.tone === 'danger' ? (
                        <AlertTriangle className="h-5 w-5 text-[#EF4444]" />
                      ) : status.tone === 'safe' ? (
                        <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
                      ) : status.tone === 'success' ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <LockOpen className="h-5 w-5 text-neutral-500" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold tracking-tight opacity-85">
                        {status.badge}
                      </div>
                      <p className="mt-1 text-sm font-medium leading-relaxed">
                        {status.message}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Clean Specs & FAQ Accordion */}
        <section id="specs-faq" className="border-t border-neutral-200/80 bg-white py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-sm font-bold text-[#2563EB]">제품 사양 &amp; 패키지 구성</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1A1A1A] sm:text-3xl">
                  가전 크기에 맞춘 S / M / L 라인업
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                  사용 중인 가전의 터치부 크기에 맞춰 세 가지 규격 중 선택할 수 있습니다.
                </p>

                <div className="mt-6 rounded-2xl border border-neutral-200/90 bg-[#F8F9FA] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-bold text-neutral-600">사이즈 옵션 미리보기</span>
                    <div className="flex items-center gap-1 rounded-lg bg-neutral-200/75 p-1">
                      {(['S', 'M', 'L'] as SizeKey[]).map((sizeKey) => (
                        <button
                          key={sizeKey}
                          type="button"
                          onClick={() => setSelectedSize(sizeKey)}
                          className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selectedSize === sizeKey
                              ? 'bg-white text-[#2563EB] shadow-xs'
                              : 'text-neutral-600 hover:text-[#1A1A1A]'
                          }`}
                        >
                          {sizeKey} 사이즈
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200/70 pt-3 text-xs">
                    <span className="font-bold text-[#1A1A1A]">{SIZE_SPECS[selectedSize].name}</span>
                    <span className="font-mono-tabular font-semibold text-[#2563EB]">
                      {SIZE_SPECS[selectedSize].dimensions}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-600">
                    추천 기기: {SIZE_SPECS[selectedSize].fit}
                  </p>
                </div>

                <div className="mt-5 overflow-hidden rounded-2xl border border-neutral-200/90 bg-[#F8F9FA]">
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-neutral-200/80">
                      <tr>
                        <th scope="row" className="w-32 px-5 py-4 font-semibold text-neutral-600">
                          사이즈 옵션
                        </th>
                        <td className="px-5 py-4 font-medium text-[#1A1A1A]">
                          S / M / L 맞춤형 3종
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="px-5 py-4 font-semibold text-neutral-600">
                          두께
                        </th>
                        <td className="px-5 py-4 font-mono-tabular font-medium text-[#1A1A1A]">
                          0.8mm 초슬림 프로파일
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="px-5 py-4 font-semibold text-neutral-600">
                          소재
                        </th>
                        <td className="px-5 py-4 font-medium text-[#1A1A1A]">
                          친환경 BPA-Free 고투명 폴리카보네이트(PC)
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="px-5 py-4 font-semibold text-neutral-600">
                          힌지 및 잠금
                        </th>
                        <td className="px-5 py-4 font-medium text-[#1A1A1A]">
                          1.5초 오토 리턴 댐퍼 힌지 + 마그네틱 자동 잠금
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="px-5 py-4 font-semibold text-neutral-600">
                          구성품
                        </th>
                        <td className="px-5 py-4 font-medium text-[#1A1A1A]">
                          SAFE LOCK 0 본품 + 여분 나노 겔 패드 2매
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-6">
                <p className="text-sm font-bold text-[#2563EB]">자주 묻는 질문</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1A1A1A] sm:text-3xl">
                  설치 전 궁금한 점을 확인하세요
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                  시인성, 탈부착 흔적, 방어 강도에 대해 가장 많이 묻는 질문 3가지를 모았습니다.
                </p>

                <div className="mt-6 space-y-3">
                  {FAQ_ITEMS.map((item, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div
                        key={item.question}
                        className="overflow-hidden rounded-2xl border border-neutral-200/90 bg-[#F8F9FA]"
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-neutral-100/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2563EB] cursor-pointer"
                        >
                          <span className="text-sm font-bold text-[#1A1A1A] sm:text-base">
                            Q. {item.question}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform duration-200 ${
                              isOpen ? 'rotate-180 text-[#2563EB]' : ''
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="border-t border-neutral-200/70 bg-white px-5 py-4 text-sm leading-relaxed text-neutral-600">
                            {item.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer & Share Link Action */}
      <footer className="border-t border-neutral-200/80 bg-[#F8F9FA] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="text-sm font-semibold text-[#1A1A1A]">
              AI 기반 생활 문제 해결 프로토타입 — SAFE LOCK 0
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              반려묘와 사람이 함께 안전한 스마트 홈 인터랙션 3D 쇼케이스
            </p>
          </div>

          <button
            type="button"
            onClick={handleShareLink}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#1A1A1A] shadow-xs transition-colors hover:border-[#2563EB]/50 hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5 shrink-0" />
            <span>체험 링크 공유하기</span>
          </button>
        </div>
      </footer>

      {/* Share Toast Notification */}
      {toastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl bg-[#1A1A1A] px-4 py-3 text-xs font-semibold text-white shadow-lg"
        >
          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>체험 링크가 클립보드에 복사되었습니다.</span>
        </div>
      )}
    </div>
  );
}
