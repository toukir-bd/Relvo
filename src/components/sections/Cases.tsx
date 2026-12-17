
"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CaseStudy } from "@/data/cases";
import ZoomablePreview from "@/components/props/ZoomablePreview";

const MOVE_VH = 0.5;
const HOLD_VH = 0.45;
const STEP_VH = MOVE_VH + HOLD_VH;
const END_HOLD_VH = 0.8;
const SCALE_MIN = 0.78;
const SCALE_MAX = 1;
const ENTER_Y = 112;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export default function Cases({ cases }: { cases: CaseStudy[] }) {
  const featuredCases = cases.slice(0, 4);
  const previewSlides = [...featuredCases.map((item) => ({ type: "case" as const, item })), { type: "cta" as const }];
  const sectionRef = useRef<HTMLElement | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const transitionScrollVh = Math.max(0, previewSlides.length - 1) * STEP_VH;
  const totalScrollVh = transitionScrollVh + END_HOLD_VH;
  const lastIndex = previewSlides.length - 1;

  useEffect(() => {
  let frameId = 0;
  const updateScrollProgress = () => {
    if (frameId) return;
    frameId = window.requestAnimationFrame(() => {
      frameId = 0;
      const section = sectionRef.current;
      if (!section) return;
      const maxScroll = Math.max(
        0,
        section.offsetHeight - window.innerHeight
      );
      const travelled = clamp(
        -section.getBoundingClientRect().top,
        0,
        maxScroll
      );
      setScrollProgress(
        maxScroll > 0 ? travelled / maxScroll : 0
      );
    });
  };

  updateScrollProgress();
    window.addEventListener("scroll", updateScrollProgress, {
      passive: true,
    });
    window.addEventListener("resize", updateScrollProgress);
    return () => {
      window.removeEventListener("scroll", updateScrollProgress);
      window.removeEventListener("resize", updateScrollProgress);
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [totalScrollVh]);

  if (featuredCases.length === 0) return null;
  const timelineProgress = scrollProgress * totalScrollVh;
  const completedSteps = Math.floor(timelineProgress / STEP_VH);
  const phaseInStep = timelineProgress - completedSteps * STEP_VH;
  const slidePosition = clamp(
    completedSteps +
    clamp((phaseInStep - HOLD_VH) / MOVE_VH, 0, 1),
    0,
    lastIndex
  );
  const displayedIndex = clamp(
    Math.floor(slidePosition + 0.5),
    0,
    lastIndex
  );
  const transitionIndex = Math.min(
    Math.floor(slidePosition),
    Math.max(0, lastIndex - 1)
  );
  const transitionProgress = clamp(
    slidePosition - transitionIndex,
    0,
    1
  );

  return (
    <section id="cases" ref={sectionRef} aria-label="Selected projects" className="cases-section relative" style={{height:`calc(100svh + ${totalScrollVh * 100}svh)`}}>
      <div className="flex flex-col gap-8 px-4 py-10 sm:py-15 md:hidden">
        <h2 className="hero-text-neon text-center text-[27px] sm:text-[39px] uppercase leading-tight tracking-tight">Work that speaks for itself</h2>
        {featuredCases.map((item) => (
          <article key={item.slug} className="overflow-hidden rounded-[28px] border border-white/10 bg-secondary/70">
            <div className="relative aspect-[1.35/1] w-full overflow-hidden">
              <Image src={item.image} alt={item.title} fill sizes="100vw" unoptimized className="object-cover" />
              <div className="absolute right-3 top-3"><ZoomablePreview src={item.image} alt={item.title} /></div>
            </div>
            <div className="px-5 py-6 sm:px-7">
              <p className="mb-3 text-xs font-[600] uppercase tracking-[1.5px] text-primary sm:text-sm">{item.badge}</p>
              <h3 className="text-[clamp(1.35rem,5vw,1.8rem)] leading-tight text-white">{item.title}</h3>
              <p className="mt-3 text-sm font-[600] tracking-[.4px] leading-relaxed text-white/75 sm:text-base">{item.description}</p>
            </div>
          </article>
        ))}
        <article className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-[28px] bg-primary/[0.04] px-6 py-10 text-center">
          <p className="text-[14px] font-[600] uppercase tracking-[1.5px] text-primary">Every idea has a bigger possibility</p>
          <h3 className="text-[25px] leading-tight text-white">Your Ideas, Our Touch</h3>
          <span className="text-[clamp(2.25rem,10vw,4rem)] font-thin leading-[.6] text-primary">More Relvo</span>
          <Link href="/projects" className="btn-relvo mt-5"><span className="btnText">Explore Best Projects</span><span className="iconArea"><ArrowUpRight aria-hidden="true" strokeWidth={1.5} /></span></Link>
        </article>
      </div>
      <div className="cases-inner top-0 sticky hidden min-h-screen w-full overflow-hidden flex-col items-center justify-center gap-4 px-3 py-4 md:flex sm:gap-8 sm:px-6 sm:py-6 lg:gap-12 lg:px-20 xl:px-24">
        <h2 className="cases-header hero-text-neon relative overflow-hidden px-2 text-center text-[clamp(2rem,7vw,3.5625rem)] uppercase leading-[1.05] -tracking-[2px] sm:-tracking-[3px]">
          work that speaks for itself
        </h2>
        <div className="cases-content grid min-h-0 w-full content-center gap-5 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-0">
          <div className="pointer-events-none absolute left-0 top-50 h-64 w-64 rounded-full bg-primary/14 blur-[80px] sm:h-120 sm:w-120 sm:blur-[90px]"/>
          <div className="cases-preview relative h-[clamp(14rem,38svh,26rem)] lg:h-[clamp(31rem,66svh,47rem)]">
            {previewSlides.map((slide, index) => {
              const item = slide.type === "case" ? slide.item : null;
              const isCurrent = index === transitionIndex;
              const isIncoming = index === transitionIndex + 1;
              const isPrevious = index < transitionIndex;
              const isFuture = index > transitionIndex + 1;
              const outgoingScale = SCALE_MAX - transitionProgress * (SCALE_MAX - SCALE_MIN);
              const incomingScale = SCALE_MIN + transitionProgress * (SCALE_MAX - SCALE_MIN);
              const scale = isCurrent ? outgoingScale : incomingScale;
              const translateY = isIncoming ? (1 - transitionProgress) * ENTER_Y : 0;
              const opacity = isCurrent
                ? 1 - transitionProgress
                : isIncoming
                  ? transitionProgress
                  : 0;
              const isVisible = !isPrevious && !isFuture && (isCurrent || isIncoming);
              return (
                <article
                  key={item?.slug ?? "all-cases-cta"}
                  aria-hidden={index !== displayedIndex}
                  className="absolute inset-0 rounded-[30px] sm:rounded-[42px]"
                  style={{
                    zIndex: index + 1,
                    opacity: isVisible ? opacity : 0,
                    transform: `translate3d(0, ${translateY}%, 0) scale(${scale})`,
                    transformOrigin: "center center",
                    willChange: "transform, opacity",
                    pointerEvents: index === displayedIndex ? "auto" : "none",
                    visibility: isVisible ? "visible" : "hidden",
                  }}
                >
                  {item ? (
                    <div>
                      <div className="absolute inset-0 overflow-hidden rounded-[30px] sm:rounded-[42px]">
                        <Image
                          src={item.image}
                          alt={item.title}
                          fill
                          priority={index === 0}
                          loading={index === 0 ? "eager" : "lazy"}
                          sizes="(max-width: 1023px) 100vw, 65vw"
                          unoptimized
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      </div>
                      <div className="relative flex h-full flex-col justify-between p-2 sm:p-3 md:p-4">
                        <div className="flex items-start justify-end">
                          <ZoomablePreview
                            src={item.image}
                            alt={item.title}
                          />
                        </div>
                      </div>
                    </div>
                    ) : (
                    <div className="relative mx-auto flex h-full w-full flex-col items-center justify-center gap-5 p-4 sm:gap-8 sm:p-8 md:p-10">
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40 rounded-[30px] sm:rounded-[42px]"
                        style={{backgroundImage: `linear-gradient(rgb(187 255 0 / 10%) 1px, transparent 1px), linear-gradient(90deg, rgb(187 255 0 / 10%) 1px, transparent 1px)`,
                          backgroundSize: "2px 2px",
                        }}
                      />
                      <p className="text-center text-[16px] sm:text-[20px] font-[500] tracking-[1.6] text-primary/80 uppercase">
                        Every idea has a bigger possibility
                      </p>
                      <h3 className="text-center text-[clamp(2rem,5vw,3.8rem)] leading-[.8] tracking-tight text-white">
                        Your Ideas, Our Touch
                      </h3>
                      <span className="text-primary font-thin text-[clamp(2.25rem,6vw,6rem)] leading-[.85] lg:text-[6rem]">
                        More Relvo
                      </span>
                      <Link href="/projects" className="btn-relvo mt-5">
                        <span className="btnText">
                          Explore Best Projects
                        </span>
                        <span className="iconArea">
                          <ArrowUpRight strokeWidth={1.5} />
                        </span>
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Project details */}
          <div className="cases-details relative min-h-[clamp(8rem,20svh,15rem)] lg:min-h-[30rem]">
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-full max-h-[24rem] w-[calc(100%+2rem)] max-w-[44rem] -translate-x-1/2 -translate-y-1/2 bg-gradient-to-r from-primary/24 via-primary/10 to-transparent blur-[90px] sm:blur-[130px]" />
            {previewSlides.map((slide, index) => {
              const isCta = slide.type === "cta";
              const item = slide.type === "case" ? slide.item : null;
              const distance = Math.abs(slidePosition - index);
              const opacity = clamp(1 - distance, 0, 1);
              const yOffset = clamp( (index - slidePosition) * 18, -18, 18 );
              return (
                <div key={item?.slug ?? "all-cases-details"} aria-hidden={index !== displayedIndex}
                  className="absolute inset-0 z-10 flex flex-col justify-center"
                  style={{ opacity, transform: `translate3d(0, ${yOffset}px, 0)`, pointerEvents:
                      index === displayedIndex ? "auto" : "none",
                  }}
                >
                  <div className="mx-auto w-full bg-gradient-to-r from-secondary/65 via-secondary/55 to-transparent px-5 py-6 sm:px-8 sm:py-9 lg:mx-0 lg:max-w-none lg:py-10 lg:pl-16 lg:pr-10">
                    <div className="mb-5 flex items-center gap-3 sm:mb-7">
                      <span aria-hidden="true" className="h-px w-8 bg-primary sm:w-12" />
                      <p className="text-sm font-[500] uppercase tracking-[2px] text-primary sm:text-[18px]">
                        {isCta ? "Some best cases" : item?.badge}
                      </p>
                    </div>
                    <span className="text-[clamp(1.5rem,2.8vw,2.75rem)] font-[400] leading-[1.12] tracking-normal text-white antialiased">
                      {isCta ? "There’re more to explore" : item?.title}
                    </span>
                    <p className="mt-4 text-[14px] font-[400] leading-relaxed tracking-[.85px] text-white/85 sm:mt-6 sm:text-lg sm:leading-[1.65] lg:text-[20px]">
                      {isCta
                        ? "Visit the cases page to see some more of our best work"
                        : item?.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
