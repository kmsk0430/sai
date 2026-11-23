import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StartupStatus } from '@/components/StartupStatus';
import { completeOnboarding, hasCompletedOnboarding } from '@/features/onboarding/repository';

interface OnboardingContextValue { completed: boolean; finish: (enableLocation: boolean, galleryLocation?: boolean) => Promise<void> }
const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [completed, setCompleted] = useState<boolean>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const finishing = useRef(false);

  useEffect(() => {
    let active = true;
    void hasCompletedOnboarding().then((value) => { if (active) setCompleted(value); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  async function finish(enableLocation: boolean, galleryLocation?: boolean) {
    if (finishing.current) return;
    finishing.current = true;
    try {
      await completeOnboarding(enableLocation, galleryLocation);
      setCompleted(true);
    } finally { finishing.current = false; }
  }

  if (completed === undefined) return <StartupStatus failed={failed} message="처음 실행 설정을 읽지 못했어요. 다시 시도해주세요."
    loadingLabel="처음 실행 설정 확인 중" onRetry={() => { setFailed(false); setAttempt((value) => value + 1); }} />;

  return <OnboardingContext.Provider value={{ completed, finish }}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (!context) throw new Error('OnboardingProvider 안에서 사용해야 합니다.');
  return context;
}
