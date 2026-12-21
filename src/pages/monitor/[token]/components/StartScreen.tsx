interface StartScreenProps {
  weddingName: string;
  monitorName: string;
  onStart: () => void;
}

export default function StartScreen({ weddingName, monitorName, onStart }: StartScreenProps) {
  return (
    <div className="min-h-screen bg-background-50 flex items-start sm:items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white border border-secondary-100 rounded-2xl p-6 text-center">
        <div className="w-14 h-14 mx-auto flex items-center justify-center rounded-full bg-primary-50 text-primary-600">
          <i className="ri-camera-lens-line text-2xl" />
        </div>
        <p className="text-[11px] font-label uppercase tracking-widest text-foreground-400 mt-4">Wall monitor</p>
        <h1 className="font-heading text-2xl text-foreground-900 mt-1">{weddingName}</h1>
        <p className="text-sm text-foreground-600 mt-3">
          Hi {monitorName}, you&apos;re the wall monitor
        </p>
        <p className="text-xs text-foreground-500 mt-2 leading-relaxed">
          Guest photos and videos come to you before they reach the big screen. Tap Post to show one, or Dismiss to leave it out.
        </p>

        <button
          type="button"
          onClick={onStart}
          className="mt-6 w-full py-4 rounded-xl bg-primary-500 text-white text-base font-label font-semibold hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-colors"
        >
          <i className="ri-play-circle-line mr-2" />Start monitoring
        </button>

        <p className="text-[11px] text-foreground-400 mt-5 leading-relaxed">
          Keep this page open during the reception. Your phone will beep when something needs checking.
        </p>
      </div>
    </div>
  );
}