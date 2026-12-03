import { useEffect, useRef } from "react";

interface AudioVisualizerProps {
  isRecording: boolean;
  isProcessing?: boolean;
  isAIProcessing?: boolean;
  stream?: MediaStream | null;
  audioLevel?: number;
}

export function AudioVisualizer({
  stream,
  isRecording,
  isProcessing = false,
  isAIProcessing = false,
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number>(0);

  useEffect(() => {
    if (!isRecording || !stream || !canvasRef.current) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.8;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    audioContextRef.current = ctx;
    analyserRef.current = analyser;

    const data = new Uint8Array(analyser.frequencyBinCount);
    const canvas = canvasRef.current;
    const canvasCtx = canvas.getContext("2d");

    const draw = () => {
      if (!canvasCtx || !analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(data);
      canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

      const barCount = 16;
      const step = Math.max(1, Math.floor(data.length / barCount));
      const barWidth = 2;
      const gap = 3;

      for (let i = 0; i < barCount; i++) {
        const value = data[i * step] || 0;
        const height = Math.max(3, (value / 255) * (canvas.height - 4));
        const x = i * (barWidth + gap);
        const y = (canvas.height - height) / 2;
        canvasCtx.fillStyle = "rgba(148, 163, 184, 0.85)";
        canvasCtx.fillRect(x, y, barWidth, height);
      }

      animationFrameRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      source.disconnect();
      ctx.close().catch(() => {});
      audioContextRef.current = null;
    };
  }, [isRecording, stream]);

  if (!isRecording) return null;

  if (stream) {
    return (
      <div className="h-[28px] flex items-center px-2">
        <canvas ref={canvasRef} width={84} height={22} />
      </div>
    );
  }

  // Honest real-time capture activity indicator when Rust WASAPI loopback is active
  const statusLabel = isAIProcessing
    ? "Analyzing..."
    : isProcessing
      ? "Transcribing..."
      : "Listening (System + Mic)";

  return (
    <div className="flex items-center gap-2 h-[28px] px-2 rounded border border-border/50 bg-muted/20">
      <span
        className={`inline-block w-2 h-2 rounded-full ${
          isAIProcessing
            ? "bg-violet-400 animate-pulse"
            : isProcessing
              ? "bg-sky-400 animate-pulse"
              : "bg-emerald-500 animate-pulse"
        }`}
      />
      <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap">
        {statusLabel}
      </span>
    </div>
  );
}
