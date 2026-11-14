import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from '@skillers/ui';
import { CheckCircle, Copy, Receipt, Share2 } from 'lucide-react';
import { gameService } from '../services/game.service';
import type { PlayerTransaction } from '../types/game';

export type ReceiptKind = 'BUY_IN' | 'CASH_OUT' | 'RAKE';

export interface TransactionReceipt {
  kind: ReceiptKind;
  transactionId: string;
  gameId: string;
  playerName: string;
  createdAt: Date;
  /** Valor da transação, sem gorjeta */
  amount: number;
  tip: number;
  /** Posição desta transação entre as do mesmo tipo do jogador no jogo (1º, 2º, ...) */
  sequence: number;
  /** Soma das transações do mesmo tipo do jogador no jogo até esta, inclusive */
  playerTotal: number;
  registeredBy?: string;
  /** true quando exibido logo após o registro (muda o cabeçalho) */
  justRegistered?: boolean;
}

const KIND_LABEL: Record<ReceiptKind, string> = {
  BUY_IN: 'Buy-in',
  CASH_OUT: 'Cashout',
  RAKE: 'Rake',
};

const txTime = (t: PlayerTransaction) => new Date(t.timestamp).getTime() || 0;

/** Monta o comprovante de uma transação a partir do histórico do jogo. */
export function buildTransactionReceipt(
  tx: PlayerTransaction,
  allTransactions: PlayerTransaction[],
  gameId: string,
  options: { registeredBy?: string; justRegistered?: boolean } = {},
): TransactionReceipt {
  const kind: ReceiptKind = tx.playerId === '0' ? 'RAKE' : tx.type;
  const tip = tx.tip ?? 0;
  // Para buy-in, `amount` inclui a gorjeta (value = amount + tip); para rake, o valor É a gorjeta
  const amount = kind === 'BUY_IN' ? tx.amount - tip : kind === 'RAKE' ? tip || tx.amount : tx.amount;

  // Transações do mesmo tipo e jogador até esta (inclusive), em ordem cronológica
  const ordered = allTransactions
    .filter(t => t.playerId === tx.playerId && t.type === tx.type)
    .sort((a, b) => txTime(a) - txTime(b) || Number(a.id) - Number(b.id));
  const index = ordered.findIndex(t => t.id === tx.id);
  const upToThis = index >= 0 ? ordered.slice(0, index + 1) : [...ordered, tx];

  return {
    kind,
    transactionId: tx.id,
    gameId,
    playerName: kind === 'RAKE' ? 'Rake da casa' : tx.playerName,
    createdAt: new Date(tx.timestamp),
    amount,
    tip: kind === 'RAKE' ? 0 : tip,
    sequence: upToThis.length,
    playerTotal: upToThis.reduce((sum, t) => sum + t.amount, 0),
    registeredBy: options.registeredBy,
    justRegistered: options.justRegistered,
  };
}

interface TransactionReceiptDialogProps {
  receipt: TransactionReceipt | null;
  onClose: () => void;
}

const formatReceiptDateTime = (date: Date) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);

const fmt = (v: number) => gameService.formatCurrency(v);

function buildReceiptText(r: TransactionReceipt): string {
  const label = KIND_LABEL[r.kind];
  const lines = [
    '🃏 SKILLERS POKER CLUB',
    `Comprovante de ${label}`,
    '',
    `Nº: ${r.transactionId}`,
    `Jogo: #${r.gameId}`,
  ];
  if (r.kind !== 'RAKE') lines.push(`Jogador: ${r.playerName}`);
  lines.push(`Data/Hora: ${formatReceiptDateTime(r.createdAt)}`, '', `Valor do ${label.toLowerCase()}: ${fmt(r.amount)}`);
  if (r.tip > 0) {
    lines.push(`Gorjeta: ${fmt(r.tip)}`, `Total pago: ${fmt(r.amount + r.tip)}`);
  }
  if (r.kind !== 'RAKE') {
    lines.push(
      '',
      `${r.sequence}º ${label.toLowerCase()} do jogador neste jogo`,
      `Total em ${label.toLowerCase()}s no jogo: ${fmt(r.playerTotal)}`,
    );
  }
  if (r.registeredBy) lines.push(`Registrado por: ${r.registeredBy}`);
  return lines.join('\n');
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className={`text-right ${strong ? 'font-bold text-base' : 'font-medium'}`}>{value}</span>
    </div>
  );
}

export function TransactionReceiptDialog({ receipt, onClose }: TransactionReceiptDialogProps) {
  const [copied, setCopied] = useState(false);

  if (!receipt) return null;

  const label = KIND_LABEL[receipt.kind];
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildReceiptText(receipt));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy receipt:', err);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.share({ title: `Comprovante de ${label}`, text: buildReceiptText(receipt) });
    } catch (err) {
      // Usuário cancelou o compartilhamento — nada a fazer
      if ((err as Error)?.name !== 'AbortError') console.error('Failed to share receipt:', err);
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false);
          onClose();
        }
      }}
    >
      <AlertDialogContent className="max-w-sm">
        <AlertDialogHeader>
          <div className="flex justify-center">
            {receipt.justRegistered ? (
              <div className="w-12 h-12 rounded-full bg-success/20 text-success flex items-center justify-center">
                <CheckCircle className="w-7 h-7" />
              </div>
            ) : (
              <div className="w-12 h-12 rounded-full bg-primary/20 text-primary flex items-center justify-center">
                <Receipt className="w-7 h-7" />
              </div>
            )}
          </div>
          <AlertDialogTitle className="text-center">
            {receipt.justRegistered ? `${label} registrado` : `Comprovante de ${label}`}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-center">
            Comprovante de {label.toLowerCase()} · Skillers Poker Club
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 space-y-2 text-sm">
          <Row label="Comprovante nº" value={receipt.transactionId} />
          <Row label="Jogo" value={`#${receipt.gameId}`} />
          {receipt.kind !== 'RAKE' && <Row label="Jogador" value={receipt.playerName} />}
          <Row label="Data/Hora" value={formatReceiptDateTime(receipt.createdAt)} />

          <div className="border-t border-dashed border-border my-2" />

          <Row label={`Valor do ${label.toLowerCase()}`} value={fmt(receipt.amount)} strong={receipt.tip <= 0} />
          {receipt.tip > 0 && (
            <>
              <Row label="Gorjeta" value={fmt(receipt.tip)} />
              <Row label="Total pago" value={fmt(receipt.amount + receipt.tip)} strong />
            </>
          )}

          {receipt.kind !== 'RAKE' && (
            <>
              <div className="border-t border-dashed border-border my-2" />
              <Row label={`${label} do jogador`} value={`${receipt.sequence}º neste jogo`} />
              <Row label={`Total em ${label.toLowerCase()}s`} value={fmt(receipt.playerTotal)} />
            </>
          )}
          {receipt.registeredBy && <Row label="Registrado por" value={receipt.registeredBy} />}
        </div>

        <AlertDialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={handleCopy} className="flex items-center gap-2">
            <Copy className="w-4 h-4" />
            {copied ? 'Copiado!' : 'Copiar'}
          </Button>
          {canShare && (
            <Button type="button" variant="outline" onClick={handleShare} className="flex items-center gap-2">
              <Share2 className="w-4 h-4" />
              Compartilhar
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            Fechar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
