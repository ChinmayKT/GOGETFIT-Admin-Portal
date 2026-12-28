import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Pencil } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { FilterBar } from "../../components/data-display/FilterBar";
import { SearchInput } from "../../components/data-display/SearchInput";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { Tooltip } from "../../components/ui/Tooltip";
import { usePagedQuery } from "../../hooks/usePagedQuery";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { listFaqs } from "../../api/faqs";
import { PAGE_SIZE } from "../../constants/pagination";
import type { Faq } from "../../types/faq";

function truncate(text: string, max: number) {
  return text.length <= max ? text : `${text.slice(0, max).trimEnd()}…`;
}

/**
 * FAQs, as the legacy portal had them: every question with its answer, a
 * search over both, Create and Edit. Oldest first (the backend's order), 25
 * per page; a new search starts again at page 1.
 * No delete, categories, status or ordering - legacy had none.
 */
export function FaqListPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(query);
  const params = useMemo(() => ({ search: search.trim() || undefined, page }), [search, page]);
  const { rows, total, loading, error, retry } = usePagedQuery(listFaqs, params);

  const create = (
    <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate("/content/faqs/new")}>
      Create FAQ
    </Button>
  );

  const columns: Column<Faq>[] = [
    {
      key: "question",
      header: "Question",
      render: (f) => (
        <Tooltip label={f.question}>
          <span style={{ display: "inline-block", maxWidth: 300 }}>{truncate(f.question, 90)}</span>
        </Tooltip>
      ),
    },
    {
      key: "answer",
      header: "Answer",
      render: (f) => (
        <Tooltip label={f.answer}>
          <span style={{ display: "inline-block", maxWidth: 420 }}>{truncate(f.answer, 120)}</span>
        </Tooltip>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="FAQs"
        breadcrumb={[{ label: "Content" }, { label: "FAQs" }]}
        description="Questions and answers shown on the FAQs screen in the app."
        actions={create}
      />

      <FilterBar>
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search questions and answers..." />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(f) => f.id}
        loading={loading}
        error={error}
        onRetry={retry}
        emptyTitle={search.trim() ? "No FAQs found" : "No FAQs yet"}
        emptyDescription={
          search.trim() ? `Nothing matches "${search.trim()}".` : "Create the first FAQ to show it in the app."
        }
        emptyAction={search.trim() ? undefined : create}
        rowActions={(f) => (
          <IconButton
            icon={<Pencil size={15} />}
            label="Edit"
            size="sm"
            onClick={() => navigate(`/content/faqs/${f.id}/edit`)}
          />
        )}
      />
      {!loading && !error && total > 0 && (
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      )}
    </>
  );
}
