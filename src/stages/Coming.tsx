/** まだ作っていない映像の場所取り。場面の構成が決まったら StageN に置きかえる */
export default function Coming({ no, title, plan }: { no: number; title: string; plan: string }) {
  return (
    <section className="mt-2 rounded-2xl border border-studio-600 bg-studio-900 p-5">
      <p className="text-xs font-bold text-ink-dim">映像{no}・準備中</p>
      <h2 className="mt-1 text-xl font-bold">{title}</h2>
      <p className="mt-3 text-sm leading-relaxed">{plan}</p>
      <p className="mt-4 text-xs text-ink-dim">場面の構成を決めてから作ります。</p>
    </section>
  );
}
