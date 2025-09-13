
'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { Button } from './ui/button';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';
import { Input } from './ui/input';

export type Cutout = {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

interface ImageCropperProps {
  imageUrl: string;
  cutouts: Cutout[];
  setCutouts: (cutouts: Cutout[] | ((prev: Cutout[]) => Cutout[])) => void;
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
  const [currentRect, setCurrentRect] = useState<Omit<Cutout, 'id' | 'name'> | null>(null);
  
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
    const target = e.target as HTMLElement;
    // Prevent drawing if clicking on an input or button inside a cutout
    if (target.closest('[data-interactive="true"]')) {
      return;
    }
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
       setCutouts((prev) => [
        ...prev,
        {
          ...currentRect,
          id: `cutout-${Date.now()}-${Math.random()}`,
          name: `Cutout ${prev.length + 1}`,
        },
      ]);
    }
    setCurrentRect(null);
  };

  const deleteCutout = (idToDelete: string) => {
    if (disabled) return;
    setCutouts((prev) => prev.filter((cutout) => cutout.id !== idToDelete));
  };

  const updateCutoutName = (id: string, name: string) => {
    if (disabled) return;
    setCutouts((prev) => prev.map(c => c.id === id ? {...c, name} : c));
  }
  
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
            key={cutout.id}
            className="absolute border-2 border-primary bg-primary/20 flex items-start justify-center p-2"
            style={{
              left: `${cutout.x}%`,
              top: `${cutout.y}%`,
              width: `${cutout.width}%`,
              height: `${cutout.height}%`,
            }}
          >
            <div data-interactive="true" className="relative w-full h-full">
                <Input
                    type="text"
                    value={cutout.name}
                    onChange={(e) => updateCutoutName(cutout.id, e.target.value)}
                    className="h-8 w-[calc(100%-40px)] bg-background/80 text-sm font-bold p-1 border-primary"
                    onClick={(e) => e.stopPropagation()} // Prevent triggering draw on click
                />
                 {!disabled && (
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute top-0 right-0 h-8 w-8 rounded-l-none"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteCutout(cutout.id);
                    }}
                    aria-label={t('step2.deleteCutoutAria', { index: index + 1 })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
            </div>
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
