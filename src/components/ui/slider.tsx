"use client";

import * as React from "react";
import {
  Slider as AriaSlider,
  type SliderProps as AriaSliderProps,
  SliderStateContext as AriaSliderStateContext,
  SliderThumb as AriaSliderThumb,
  type SliderThumbProps as AriaSliderThumbProps,
  SliderTrack as AriaSliderTrack,
  type SliderTrackProps as AriaSliderTrackProps,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

function Slider({
  className,
  orientation = "horizontal",
  ...props
}: AriaSliderProps) {
  return (
    <AriaSlider
      data-slot="slider"
      className={composeRenderProps(className, (className) =>
        cn(
          "relative flex touch-none items-center select-none",
          {
            "h-full": orientation === "vertical",
            "w-full": orientation === "horizontal",
          },
          className,
        ),
      )}
      orientation={orientation}
      {...props}
    />
  );
}

function SliderTrack({ className, ...props }: AriaSliderTrackProps) {
  return (
    <AriaSliderTrack
      data-slot="slider-track"
      className={composeRenderProps(className, (className, renderProps) =>
        cn(
          {
            "h-2 w-full": renderProps.orientation === "horizontal",
            "h-full w-2": renderProps.orientation === "vertical",
          },
          "relative grow rounded-full bg-secondary",
          /* Disabled */
          "disabled:opacity-50",
          className,
        ),
      )}
      {...props}
    />
  );
}

function SliderRange({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const state = React.useContext(AriaSliderStateContext);
  // Slider の外で使われたときは何も描かない
  if (!state) return null;
  const orientation = state.orientation === "vertical" ? "height" : "width";
  return (
    <div
      data-slot="slider-range"
      style={{ [orientation]: `${state.getThumbPercent(0) * 100}%` }}
      className={cn(
        "absolute rounded-full bg-primary",
        {
          "h-full": state.orientation === "horizontal",
          "bottom-0 w-full": state.orientation === "vertical",
        },
        className,
      )}
      {...props}
    />
  );
}

function SliderThumb({ className, ...props }: AriaSliderThumbProps) {
  return (
    <AriaSliderThumb
      data-slot="slider-thumb"
      className={composeRenderProps(className, (className) =>
        cn(
          "top-1/2 left-1/2 block size-5 rounded-full border-2 border-primary bg-background ring-offset-background transition-colors",
          /* Disabled */
          "disabled:pointer-events-none",
          /* Focus Visible */
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden",
          className,
        ),
      )}
      {...props}
    />
  );
}

export { Slider, SliderRange, SliderThumb, SliderTrack };
