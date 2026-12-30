'use client';

import React from 'react';
import Link from 'next/link';
import { FaWhatsapp, FaPrint, FaArrowLeft } from 'react-icons/fa';

interface PublicDocToolbarProps {
  docNumber: string;
  documentTitle: string;
  publicUrl: string;
  backHref?: string;
  backLabel?: string;
  shareMessage?: string;
}

export default function PublicDocToolbar({
  docNumber,
  documentTitle,
  publicUrl,
  backHref = '/',
  backLabel = 'Home',
  shareMessage,
}: PublicDocToolbarProps) {
  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      const prevTitle = document.title;
      const safeDoc = String(documentTitle || 'Document')
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      document.title = `${docNumber}_${safeDoc}`;
      window.print();
      setTimeout(() => {
        document.title = prevTitle;
      }, 800);
    }
  };

  const defaultShare = [
    `🚕 *URGENT TAXIS — ${String(documentTitle || 'DOCUMENT').toUpperCase()}*`,
    `📄 Ref: *${docNumber}*`,
    `🔗 View / Download PDF:`,
    publicUrl,
    ``,
    `📞 24×7 Helpline: +91 7310651940`,
  ].join('\n');

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage || defaultShare)}`;

  return (
    <div className="print:hidden bg-slate-900 text-white py-3 px-4 sticky top-0 z-50 shadow-lg border-b border-slate-800">
      <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="text-slate-300 hover:text-white flex items-center gap-1.5 font-bold text-xs sm:text-sm bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-lg transition-colors"
          >
            <FaArrowLeft className="text-xs" />
            <span>{backLabel}</span>
          </Link>
          <span className="text-slate-600 hidden sm:inline">|</span>
          <span className="tabular-nums text-slate-200 text-xs sm:text-sm font-black tracking-wider">
            {docNumber}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#059669] hover:bg-[#047857] text-white font-black px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all"
            title="Share PDF link on WhatsApp"
          >
            <FaWhatsapp className="text-sm" />
            <span className="hidden sm:inline">Share on WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handlePrint}
            className="bg-brand-blue hover:bg-blue-600 text-white font-black px-4 py-2 rounded-xl text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer"
          >
            <FaPrint className="text-xs" />
            <span>Download / Print PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
