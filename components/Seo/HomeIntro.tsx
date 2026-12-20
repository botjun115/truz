export function HomeIntro({ padded = true }: { padded?: boolean }) {
  return (
    <section className={padded ? "px-5 pb-5 pt-4" : "pb-4 pt-1"}>
      <h1 className="text-[17px] font-bold leading-6 text-ink">
        Truzは、努力と挑戦を記録・共有するSNS
      </h1>
      <p className="mt-2 text-sm leading-6 text-soft">
        Truzは、努力を記録するSNSです。加工なしで自分の挑戦や日々の努力を残せます。
      </p>
      <h2 className="mt-4 text-sm font-semibold text-ink">STARTからENDまで記録する</h2>
      <p className="mt-1 text-sm leading-6 text-soft">
        挑戦の始まりをSTART、終わりをENDとして残し、その間の努力を記録します。
      </p>
      <h2 className="mt-3 text-sm font-semibold text-ink">挑戦を共有する</h2>
      <p className="mt-1 text-sm leading-6 text-soft">
        記録したSTARTとENDをFeedで共有し、ほかの人の挑戦も見られます。
      </p>
    </section>
  );
}
