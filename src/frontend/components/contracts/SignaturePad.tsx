
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

type Props = {
  onChange: (signature: string | null) => void;
  disabled?: boolean;
};

export default function SignaturePad({
  onChange,
  disabled = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{
    x: number;
    y: number;
  } | null>(null);

  const [hasSignature, setHasSignature] =
    useState(false);

  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const ratio = Math.min(
      window.devicePixelRatio || 1,
      3,
    );

    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#172033";
  }, []);

  useEffect(() => {
    setupCanvas();
  }, [setupCanvas]);

  const getPoint = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    const rect =
      event.currentTarget.getBoundingClientRect();

    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const startDrawing = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    if (disabled) return;
    if (event.pointerType === "mouse" &&
        event.button !== 0) return;

    const canvas = event.currentTarget;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.setPointerCapture(event.pointerId);

    const point = getPoint(event);
    drawingRef.current = true;
    lastPointRef.current = point;

    ctx.beginPath();
    ctx.arc(point.x, point.y, 1.25, 0, Math.PI * 2);
    ctx.fillStyle = "#172033";
    ctx.fill();

    setHasSignature(true);
    onChangeRef.current(null);
  };

  const draw = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    if (disabled || !drawingRef.current) return;

    const ctx =
      event.currentTarget.getContext("2d");
    const last = lastPointRef.current;

    if (!ctx || !last) return;

    const point = getPoint(event);

    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();

    lastPointRef.current = point;
  };

  const stopDrawing = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    if (!drawingRef.current) return;

    drawingRef.current = false;
    lastPointRef.current = null;

    const canvas = event.currentTarget;

    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    if (hasSignature) {
      onChangeRef.current(
        canvas.toDataURL("image/png"),
      );
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas || disabled) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(
      0,
      0,
      canvas.width,
      canvas.height,
    );

    drawingRef.current = false;
    lastPointRef.current = null;
    setHasSignature(false);
    onChangeRef.current(null);
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-white/20 bg-white">
        <canvas
          ref={canvasRef}
          className="block h-44 w-full touch-none cursor-crosshair"
          style={{ touchAction: "none" }}
          onPointerDown={startDrawing}
          onPointerMove={draw}
          onPointerUp={stopDrawing}
          onPointerCancel={stopDrawing}
          aria-label="Área para dibujar tu firma"
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-white/60">
          Firma con el mouse o con tu dedo.
        </p>

        <button
          type="button"
          onClick={clear}
          disabled={disabled || !hasSignature}
          className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          Borrar firma
        </button>
      </div>
    </div>
  );
}
