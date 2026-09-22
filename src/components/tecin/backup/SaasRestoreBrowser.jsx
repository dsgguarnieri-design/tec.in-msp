import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronRight, ChevronDown, Folder, Search, ArrowRight } from "lucide-react";

const MAX_RESTORE_BYTES = 25 * 1024 * 1024;

// Remove os sufixos de armazenamento para exibir o nome original do arquivo
export function stripStorageSuffix(name) {
  return name.replace(/\.enc$/, "").replace(/\.gz$/, "");
}

export function formatBytes(b) {
  if (!b || b <= 0) return "0 B";
  if (b >= 1024 * 1024 * 1024) return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
  if (b >= 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024).toFixed(1)} KB`;
}

// Constroi a arvore de pastas a partir das chaves S3 da copia — a restauracao
// replica exatamente a estrutura de pastas na qual o backup foi gravado
function buildTree(files, rootPrefix) {
  const root = { name: "Cópia", path: "", children: new Map(), files: [], count: 0, size: 0 };
  for (const f of files) {
    const parts = f.key.slice(rootPrefix.length).split("/");
    const fileName = parts.pop();
    let node = root;
    for (const seg of parts) {
      if (!node.children.has(seg)) {
        node.children.set(seg, {
          name: seg,
          path: node.path ? `${node.path}/${seg}` : seg,
          children: new Map(),
          files: [],
          count: 0,
          size: 0,
        });
      }
      node = node.children.get(seg);
    }
    node.files.push({ key: f.key, name: fileName, size: f.size });
  }
  const compute = (n) => {
    n.count = n.files.length;
    n.size = n.files.reduce((a, f) => a + (f.size || 0), 0);
    for (const c of n.children.values()) {
      compute(c);
      n.count += c.count;
      n.size += c.size;
    }
  };
  compute(root);
  return root;
}

// Lista todos os arquivos (elegíveis ao restore) abaixo de um no da arvore
function descendantFiles(node) {
  const list = [...node.files];
  for (const c of node.children.values()) list.push(...descendantFiles(c));
  return list.filter(f => (f.size || 0) <= MAX_RESTORE_BYTES);
}

function TreeNode({ node, depth, expanded, toggleExpand, currentFolder, onSelectFolder, selected, onToggleFolder }) {
  const eligible = descendantFiles(node);
  const selectedHere = eligible.filter(f => selected.has(f.key)).length;
  const state = selectedHere === 0 ? "none" : selectedHere === eligible.length ? "all" : "some";
  const hasChildren = node.children.size > 0;
  const isOpen = expanded.has(node.path);
  return (
    <div>
      <div
        className={`flex items-center gap-1 px-1.5 py-1 rounded cursor-pointer text-xs ${currentFolder === node.path ? "bg-secondary font-medium" : "hover:bg-secondary/40"}`}
        style={{ paddingLeft: depth * 12 + 4 }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="p-0.5 rounded hover:bg-secondary"
            aria-label={isOpen ? `Recolher ${node.name}` : `Expandir ${node.name}`}
            onClick={(e) => { e.stopPropagation(); toggleExpand(node.path); }}
          >
            {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>
        ) : (
          <span className="w-4" />
        )}
        <Checkbox
          checked={state === "all"}
          onCheckedChange={() => onToggleFolder(node)}
          aria-label={`Selecionar ${node.name}`}
          className={state === "some" ? "opacity-50" : ""}
        />
        <button
          type="button"
          className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
          onClick={() => onSelectFolder(node)}
        >
          <Folder className={`w-3.5 h-3.5 shrink-0 ${currentFolder === node.path ? "text-primary" : "text-foreground/40"}`} />
          <span className="truncate">{node.name}</span>
          <span className="text-foreground/35 shrink-0 ml-auto">{node.count} item(ns)</span>
        </button>
      </div>
      {isOpen && [...node.children.values()].map(c => (
        <TreeNode
          key={c.path}
          node={c}
          depth={depth + 1}
          expanded={expanded}
          toggleExpand={toggleExpand}
          currentFolder={currentFolder}
          onSelectFolder={onSelectFolder}
          selected={selected}
          onToggleFolder={onToggleFolder}
        />
      ))}
    </div>
  );
}

// Navegacao de restauracao: arvore de pastas a esquerda, arquivos da pasta
// selecionada a direita, com checkboxes de selecao (arquivo ou pasta inteira)
export default function SaasRestoreBrowser({ files, rootPrefix, onConfirm }) {
  const tree = useMemo(() => buildTree(files, rootPrefix), [files, rootPrefix]);
  const [expanded, setExpanded] = useState(() => {
    // Abre os dois primeiros niveis por padrao (raiz -> caixa/usuario)
    const set = new Set([""]);
    const walk = (n, d) => {
      if (d >= 2) return;
      for (const c of n.children.values()) { set.add(c.path); walk(c, d + 1); }
    };
    walk(tree, 0);
    return set;
  });
  const [currentFolder, setCurrentFolder] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(new Map());

  const currentNode = useMemo(() => {
    if (!currentFolder) return tree;
    let node = tree;
    for (const seg of currentFolder.split("/")) {
      node = node.children.get(seg);
      if (!node) return tree;
    }
    return node;
  }, [currentFolder, tree]);

  const toggleExpand = (path) =>
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path); else next.add(path);
      return next;
    });

  const toggleFile = (file) =>
    setSelected(prev => {
      const next = new Map(prev);
      if (next.has(file.key)) next.delete(file.key); else next.set(file.key, file);
      return next;
    });

  const toggleFolder = (node) =>
    setSelected(prev => {
      const eligible = descendantFiles(node);
      const allSelected = eligible.every(f => prev.has(f.key));
      const next = new Map(prev);
      eligible.forEach(f => (allSelected ? next.delete(f.key) : next.set(f.key, f)));
      return next;
    });

  const searchLower = search.trim().toLowerCase();
  const visibleFiles = useMemo(() => {
    if (searchLower) {
      // Busca global: atravessa todas as pastas da copia
      const all = [];
      const walk = (n) => {
        n.files.forEach(f => all.push(f));
        n.children.values().forEach(walk);
      };
      walk(tree);
      return all
        .filter(f => stripStorageSuffix(f.name).toLowerCase().includes(searchLower))
        .slice(0, 300);
    }
    return currentNode.files;
  }, [searchLower, currentNode, tree]);

  const selectedBytes = [...selected.values()].reduce((a, f) => a + (f.size || 0), 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="relative flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-foreground/40" />
          <Input
            className="h-8 pl-8 text-xs"
            placeholder="Buscar arquivo pelo nome…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <p className="text-[11px] text-foreground/50">
          {selected.size > 0
            ? `${selected.size} arquivo(s) selecionado(s) • ${formatBytes(selectedBytes)}`
            : "Marque pastas ou arquivos para restaurar"}
        </p>
      </div>

      <div className="border rounded-md overflow-hidden flex h-[380px]">
        {/* Painel esquerdo: estrutura de pastas do backup */}
        <div className="w-64 border-r overflow-y-auto bg-secondary/30 p-1.5" aria-label="Pastas">
          <p className="px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">Pastas</p>
          {[...tree.children.values()].map(c => (
            <TreeNode
              key={c.path}
              node={c}
              depth={0}
              expanded={expanded}
              toggleExpand={toggleExpand}
              currentFolder={currentFolder}
              onSelectFolder={(n) => setCurrentFolder(n.path)}
              selected={selected}
              onToggleFolder={toggleFolder}
            />
          ))}
          {tree.children.size === 0 && (
            <p className="px-2 py-4 text-xs text-foreground/40 text-center">Nenhuma pasta nesta cópia</p>
          )}
        </div>

        {/* Painel direito: arquivos da pasta / resultado da busca */}
        <div className="flex-1 overflow-y-auto" aria-label="Arquivos">
          <div className="sticky top-0 bg-background border-b grid grid-cols-[1fr_auto] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-foreground/40 z-10">
            <span>Nome{searchLower && " (resultado da busca em todas as pastas)"}</span>
            <span>Tamanho</span>
          </div>
          {visibleFiles.length === 0 && (
            <p className="py-8 text-center text-xs text-foreground/50">Nenhum arquivo nesta pasta</p>
          )}
          {visibleFiles.map(f => {
            const tooBig = (f.size || 0) > MAX_RESTORE_BYTES;
            return (
              <label
                key={f.key}
                className={`grid grid-cols-[auto_1fr_auto] gap-2 items-center px-3 py-1.5 text-xs border-b last:border-0 hover:bg-secondary/40 ${tooBig ? "opacity-50" : "cursor-pointer"}`}
                title={tooBig ? "Acima de 25 MB — não restaurável pelo painel" : f.key}
              >
                <Checkbox
                  checked={selected.has(f.key)}
                  disabled={tooBig}
                  onCheckedChange={() => toggleFile(f)}
                  aria-label={`Selecionar ${stripStorageSuffix(f.name)}`}
                />
                <span className="truncate text-foreground/80">{stripStorageSuffix(f.name)}</span>
                <span className="text-foreground/40 shrink-0">{formatBytes(f.size)}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-[11px] text-foreground/40">
          Arquivos acima de 25 MB não são restauráveis pelo painel
        </p>
        <Button
          size="sm"
          className="h-8 text-xs"
          disabled={selected.size === 0}
          onClick={() => onConfirm([...selected.values()])}
        >
          Avançar ({selected.size}) <ArrowRight className="w-3.5 h-3.5 ml-1" />
        </Button>
      </div>
    </div>
  );
}