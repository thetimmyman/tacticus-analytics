'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from './cn'

const RadixDialog = DialogPrimitive.Root

const RadixDialogTrigger = DialogPrimitive.Trigger

const RadixDialogPortal = DialogPrimitive.Portal

const RadixDialogClose = DialogPrimitive.Close

const RadixDialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={`
      fixed inset-0 z-50 bg-(--modal-overlay-bg) backdrop-blur-xs 
      data-[state=open]:animate-in data-[state=closed]:animate-out 
      data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0
      ${className || ''}
    `}
    {...props}
  />
))
RadixDialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const RadixDialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <RadixDialogPortal>
    <RadixDialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed inset-0 z-50 m-auto grid h-fit max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_1.5rem)] max-w-lg grid-cols-1 gap-4 overflow-y-auto overscroll-contain rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) p-4 text-primary-wh40k shadow-xl sm:p-6',
        'duration-200 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-1.5 top-1.5 grid size-11 place-items-center rounded-lg text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary) disabled:pointer-events-none sm:right-3 sm:top-3">
        <X className="size-5" aria-hidden="true" />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </RadixDialogPortal>
))
RadixDialogContent.displayName = DialogPrimitive.Content.displayName

const RadixDialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={`flex min-w-0 flex-col space-y-1.5 text-left [&>h2]:pr-11 ${className || ''}`}
    {...props}
  />
)
RadixDialogHeader.displayName = 'DialogHeader'

const RadixDialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={`flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end ${className || ''}`}
    {...props}
  />
)
RadixDialogFooter.displayName = 'DialogFooter'

const RadixDialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={`text-lg font-semibold leading-snug tracking-tight wrap-anywhere text-primary-wh40k ${className || ''}`}
    {...props}
  />
))
RadixDialogTitle.displayName = DialogPrimitive.Title.displayName

const RadixDialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={`text-sm text-secondary-wh40k ${className || ''}`}
    {...props}
  />
))
RadixDialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  RadixDialog,
  RadixDialogPortal,
  RadixDialogOverlay,
  RadixDialogClose,
  RadixDialogTrigger,
  RadixDialogContent,
  RadixDialogHeader,
  RadixDialogFooter,
  RadixDialogTitle,
  RadixDialogDescription
}
