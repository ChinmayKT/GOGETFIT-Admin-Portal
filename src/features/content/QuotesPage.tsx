import { useMemo, useState } from "react";
import { FilterBar } from "../../components/data-display/FilterBar";
import { SearchInput } from "../../components/data-display/SearchInput";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { ApiError } from "../../api/client";
import { Plus, Pencil, Trash2, Check, X } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { PAGE_SIZE } from "../../constants/pagination";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Field } from "../../components/forms/Field";
import { Textarea } from "../../components/forms/Textarea";
import { useToast } from "../../components/feedback/ToastProvider";
import { listQuotes, createQuote, updateQuote, deleteQuote } from "../../api/quotes";
import { usePagedQuery } from "../../hooks/usePagedQuery";
import { formatDateTime } from "../../utils/format";
import { QUOTE_TEXT_MAX, type Quote } from "../../types/quote";

/** The server's own message (validation, duplicate, not found), else [fallback]. */
function messageOf(cause: unknown, fallback: string) {
  return cause instanceof ApiError && cause.message ? cause.message : fallback;
}

/**
 * Quotes on the real API (/api/admin/quotes): the legacy quotes and any added
 * here, inline add / edit, delete after confirming, search by text or id.
 * The server picks one at random per app launch from this list, so a change
 * shows on the next app launch - no app update. 25 per page; a new search
 * starts again at page 1.
 */
export function QuotesPage() {
  const { show } = useToast();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(query);
  const params = useMemo(() => ({ search: search.trim() || undefined, page }), [search, page]);
  const { rows, total, loading, error, retry } = usePagedQuery(listQuotes, params);

  const [newDraft, setNewDraft] = useState<Quote | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [validationError, setValidationError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Quote | null>(null);
  const [deleting, setDeleting] = useState(false);

  const displayRows = newDraft ? [newDraft, ...rows] : rows;
  const searching = !!search.trim();

  function handleAddClick() {
    if (editingId) return;
    const draft: Quote = {
      id: `new_${Date.now()}`,
      text: "",
      legacyQuoteId: null,
      updatedBy: null,
      createdAt: null,
      updatedAt: null,
    };
    setNewDraft(draft);
    setEditingId(draft.id);
    setDraftText("");
    setValidationError(false);
  }

  function startEdit(q: Quote) {
    if (editingId) return;
    setEditingId(q.id);
    setDraftText(q.text);
    setValidationError(false);
  }

  function cancelEdit() {
    if (newDraft && editingId === newDraft.id) setNewDraft(null);
    setEditingId(null);
    setDraftText("");
    setValidationError(false);
  }

  async function saveEdit(q: Quote) {
    const text = draftText.trim();
    if (!text) {
      setValidationError(true);
      return;
    }
    setSaving(true);
    try {
      if (newDraft && q.id === newDraft.id) {
        await createQuote(text);
        show("Quote added");
        setNewDraft(null);
        // The server lists new quotes last (legacy first, then oldest first), so
        // jump to the last page of the full list to show the one just added.
        const all = searching ? (await listQuotes({ page: 1 }).catch(() => null))?.total : total + 1;
        if (all !== undefined) {
          setQuery("");
          setPage(Math.max(1, Math.ceil(all / PAGE_SIZE)));
        }
      } else {
        await updateQuote(q.id, text);
        show("Quote updated");
      }
      setEditingId(null);
      setValidationError(false);
      retry();
    } catch (cause) {
      // The row stays in edit mode with the text kept, so nothing is lost.
      show(messageOf(cause, "Couldn't save the quote. Try again."), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteQuote(deleteTarget.id);
      show("Quote deleted", "info");
      setDeleteTarget(null);
      // The last row of a later page: step back instead of showing an empty page.
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else retry();
    } catch (cause) {
      // Never removed from the list unless the server deleted it.
      show(messageOf(cause, "Couldn't delete the quote. Try again."), "error");
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Quote>[] = [
    {
      key: "legacyQuoteId",
      header: "ID",
      width: "80px",
      render: (q) => (q.legacyQuoteId === null ? <span title={q.id}>New</span> : String(q.legacyQuoteId)),
    },
    {
      key: "text",
      header: "Quote",
      width: "50%",
      render: (q) =>
        editingId === q.id ? (
          <Field error={validationError ? "Quote text is required" : undefined}>
            <Textarea
              rows={2}
              autoFocus
              value={draftText}
              maxLength={QUOTE_TEXT_MAX}
              aria-label="Quote text"
              error={validationError}
              onChange={(e) => {
                setDraftText(e.target.value);
                setValidationError(false);
              }}
              style={{ width: "100%" }}
            />
          </Field>
        ) : (
          <span>{q.text}</span>
        ),
    },
    { key: "createdAt", header: "Created On", width: "170px", render: (q) => (q.createdAt ? formatDateTime(q.createdAt) : "—") },
    {
      key: "updatedAt",
      header: "Updated",
      width: "200px",
      render: (q) =>
        q.updatedAt ? (
          <span>
            {formatDateTime(q.updatedAt)}
            {q.updatedBy ? <><br /><small>by {q.updatedBy}</small></> : null}
          </span>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Quotes"
        breadcrumb={[{ label: "Content" }, { label: "Quotes" }]}
        description={`Motivational quotes - the app shows one at random on each launch (Daily Welcome and the end of Home). Edit any row inline.${
          loading ? "" : ` ${total} ${searching ? "matching" : "in total"}.`
        }`}
        actions={
          <Button variant="primary" icon={<Plus size={15} />} onClick={handleAddClick} disabled={!!editingId}>
            Add Quote
          </Button>
        }
      />

      <FilterBar>
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search by quote text or ID..." />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={displayRows}
        getRowId={(q) => q.id}
        loading={loading}
        error={error}
        onRetry={retry}
        emptyTitle={searching ? "No quotes found" : "No quotes yet"}
        emptyDescription={
          searching ? `Nothing matches "${search.trim()}".` : "Add your first quote to display it in the app."
        }
        emptyAction={
          searching ? undefined : (
            <Button variant="primary" icon={<Plus size={15} />} onClick={handleAddClick}>
              Add Quote
            </Button>
          )
        }
        rowActions={(q) =>
          editingId === q.id ? (
            <div style={{ display: "flex", gap: 4 }}>
              <IconButton icon={<Check size={15} />} label="Save" size="sm" disabled={saving} onClick={() => saveEdit(q)} />
              <IconButton icon={<X size={15} />} label="Cancel" size="sm" disabled={saving} onClick={cancelEdit} />
            </div>
          ) : (
            <div style={{ display: "flex", gap: 4 }}>
              <IconButton icon={<Pencil size={15} />} label="Edit" size="sm" disabled={!!editingId} onClick={() => startEdit(q)} />
              <IconButton
                icon={<Trash2 size={15} />}
                label="Delete"
                size="sm"
                variant="danger"
                disabled={!!editingId}
                onClick={() => setDeleteTarget(q)}
              />
            </div>
          )
        }
      />
      {!loading && !error && total > 0 && (
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete quote?"
        description="This quote will be permanently removed and will no longer be shown in the app."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </>
  );
}
