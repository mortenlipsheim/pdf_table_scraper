'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { Button } from './ui/button';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

export type Cutout = {
  x: number;
  y: number;
  width: number;
  height: number;
};

interface ImageCropperProps {
  imageUrl: string;
  cutouts: Cutout[];
  setCutouts: React.Dispatch<React.SetStateAction<Cutout[]>>;
  disabled?: boolean;
}

export function ImageCropper({
  imageUrl,
  cutouts,
  setCutouts,
  disabled = false,
}: ImageCropperProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPoint, setStartPoint] = useState({ x: 0, y: 0 });
  const [currentRect, setCurrentRect] = useState<Cutout | null>(null);

  const getMousePos = (e: React.MouseEvent<HTMLDivElement>): { x: number; y: number } | null => {
    const container = containerRef.current;
    if (!container) return null;

    const rect = container.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / container.offsetWidth) * 100;
    const y = ((e.clientY - rect.top) / container.offsetHeight) * 100;

    return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    const pos = getMousePos(e);
    if (!pos) return;

    e.preventDefault();
    setIsDrawing(true);
    setStartPoint(pos);
    setCurrentRect({ ...pos, width: 0, height: 0 });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || disabled) return;
    const pos = getMousePos(e);
    if (!pos || !startPoint) return;

    e.preventDefault();
    const width = Math.abs(pos.x - startPoint.x);
    const height = Math.abs(pos.y - startPoint.y);
    const newX = Math.min(pos.x, startPoint.x);
    const newY = Math.min(pos.y, startPoint.y);

    setCurrentRect({ x: newX, y: newY, width, height });
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || disabled) return;
    e.preventDefault();
    setIsDrawing(false);
    if (currentRect && currentRect.width > 1 && currentRect.height > 1) {
      setCutouts([...cutouts, currentRect]);
    }
    setCurrentRect(null);
  };

  const deleteCutout = (indexToDelete: number) => {
    if (disabled) return;
    setCutouts(cutouts.filter((_, index) => index !== indexToDelete));
  };
  
  return (
    <div className="relative w-full select-none border rounded-lg overflow-hidden">
      <div
        ref={containerRef}
        className={cn('relative w-full h-auto', disabled ? 'cursor-not-allowed' : 'cursor-crosshair')}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <Image
          src={imageUrl}
          alt={t('step2.imageAlt')}
          width={1200}
          height={1600}
          className="w-full h-auto pointer-events-none"
          priority
        />
        {/* Render existing cutouts */}
        {cutouts.map((cutout, index) => (
          <div
            key={index}
            className="absolute border-2 border-primary bg-primary/20 flex items-center justify-center"
            style={{
              left: `${cutout.x}%`,
              top: `${cutout.y}%`,
              width: `${cutout.width}%`,
              height: `${cutout.height}%`,
            }}
          >
            <span className="absolute -top-6 -left-px bg-primary text-primary-foreground text-xs font-bold px-1.5 py-0.5 rounded-t-md">
              {index + 1}
            </span>
            {!disabled && (
              <Button
                variant="destructive"
                size="icon"
                className="absolute -top-7 -right-px h-6 w-6 rounded-t-md rounded-b-none"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteCutout(index);
                }}
                aria-label={t('step2.deleteCutoutAria', { index: index + 1 })}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        ))}

        {/* Render current drawing rectangle */}
        {isDrawing && currentRect && (
          <div
            className="absolute border-2 border-dashed border-accent bg-accent/30"
            style={{
              left: `${currentRect.x}%`,
              top: `${currentRect.y}%`,
              width: `${currentRect.width}%`,
              height: `${currentRect.height}%`,
            }}
          />
        )}
      </div>
       {disabled && (
          <div className="absolute inset-0 bg-background/50 backdrop-blur-[2px] z-10" />
        )}
    </div>
  );
}
