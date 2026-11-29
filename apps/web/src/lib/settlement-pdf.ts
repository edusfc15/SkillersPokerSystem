import { gameService } from '../services/game.service';
import { settlementBalance, type SettlementRecord } from '../http/settlement.service';

export interface SettlementPdfPlayer {
  playerName: string;
  records: SettlementRecord[];
}

const fmt = (v: number) => gameService.formatCurrency(v);

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const timeFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function balanceLabel(balance: number) {
  if (Math.abs(balance) < 0.005) return 'Zerado';
  return balance < 0 ? `Jogador paga ${fmt(-balance)}` : `Jogador recebe ${fmt(balance)}`;
}

/**
 * Gera e baixa o PDF da lista de fechamento: resumo por jogador + detalhamento dos registros.
 * As libs são carregadas sob demanda para não pesar no bundle inicial.
 */
export async function exportSettlementPdf(players: SettlementPdfPlayer[], options: { subtitle?: string } = {}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const now = new Date();
  const marginX = 40;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Skillers Poker Club — Fechamento', marginX, 50);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100);
  doc.text(`Gerado em ${dateTimeFmt.format(now)}${options.subtitle ? ` · ${options.subtitle}` : ''}`, marginX, 66);
  doc.setTextColor(0);

  const all = players.flatMap(p => p.records);
  const totals = settlementBalance(all);

  // Resumo por jogador
  autoTable(doc, {
    startY: 82,
    head: [['Jogador', 'Registros', 'Buy-ins', 'Cashouts', 'Saldo']],
    body: players.map(p => {
      const b = settlementBalance(p.records);
      return [p.playerName, String(p.records.length), fmt(b.buyIns), fmt(b.cashouts), balanceLabel(b.balance)];
    }),
    foot: [['Total', String(all.length), fmt(totals.buyIns), fmt(totals.cashouts), balanceLabel(totals.balance)]],
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [30, 41, 59] },
    footStyles: { fillColor: [226, 232, 240], textColor: 20, fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    margin: { left: marginX, right: marginX },
  });

  // Detalhamento por jogador
  for (const p of players) {
    const b = settlementBalance(p.records);
    const records = [...p.records].sort(
      (x, y) => Number(x.gameId) - Number(y.gameId) || x.createdAt.localeCompare(y.createdAt),
    );
    // biome-ignore lint/suspicious/noExplicitAny: lastAutoTable é adicionado pelo plugin
    const prevY = (doc as any).lastAutoTable.finalY as number;
    autoTable(doc, {
      startY: prevY + 24,
      head: [
        [{ content: `${p.playerName} — ${balanceLabel(b.balance)}`, colSpan: 4, styles: { halign: 'left' } }],
        ['Jogo', 'Tipo', 'Data/Hora', 'Valor'],
      ],
      body: records.map(r => [
        `#${r.gameId} · ${dateFmt.format(new Date(r.gameDate))}`,
        r.type === 'BUY_IN' ? 'Buy-in' : 'Cashout',
        timeFmt.format(new Date(r.createdAt)),
        fmt(r.amount),
      ]),
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 3 },
      headStyles: { fillColor: [71, 85, 105] },
      columnStyles: { 3: { halign: 'right' } },
      margin: { left: marginX, right: marginX },
      rowPageBreak: 'avoid',
    });
  }

  // Rodapé com paginação
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Página ${i} de ${pages}`, pageWidth - marginX, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
  }

  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  doc.save(`fechamento-${stamp}.pdf`);
}
