'use client';

import Link, { useLinkStatus } from 'next/link';
import { useEffect, type ComponentProps } from 'react';
import { beginActivity } from '@/lib/activity';

function LinkActivity() {
  const { pending } = useLinkStatus();
  useEffect(() => pending ? beginActivity() : undefined, [pending]);
  return null;
}

export default function ProgressLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}>{children}<LinkActivity /></Link>;
}
