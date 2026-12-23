import { useEffect } from 'react';
import { resetView } from '../three/view.ts';
import { useShow } from '../ui/Story.tsx';
import { StartShow } from './StartShow.ts';

/** トップの絵。重い 3D はここだけにして、文と入口を先に出す。ページのスクロールを止めないように、操作は受けない */
export default function Hero() {
  const { canvasRef, capRef } = useShow((c) => {
    const s = new StartShow(c);
    s.setScene(0);
    return s;
  });
  useEffect(() => {
    resetView();
  }, []);
  return (
    <>
      <canvas ref={canvasRef} className="telop pointer-events-none block h-full w-full" aria-label="荷重で色とたわみが変わる鋼の桁" />
      <p ref={capRef} hidden />
      <p className="absolute bottom-1.5 left-1.5 rounded-md bg-white/85 px-1.5 text-[13px] text-ink-dim">たわみは 60 倍に誇張</p>
    </>
  );
}
