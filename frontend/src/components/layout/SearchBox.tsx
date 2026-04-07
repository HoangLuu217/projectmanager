import { useCallback, useEffect, useRef, useState } from 'react';
import { searchService, type SearchResult } from '../../services/search.service';

type SearchBoxProps = {
  onResultSelect?: (result: SearchResult) => void;
  placeholder?: string;
};

export const SearchBox = ({ onResultSelect, placeholder = 'Search projects, tasks, teams...' }: SearchBoxProps) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performSearch = useCallback(async (searchQuery: string) => {
    if (searchQuery.length < 2) {
      setResults([]);
      return;
    }

    setIsLoading(true);
    try {
      const data = await searchService.searchAll(searchQuery);
      setResults(data);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.currentTarget.value;
    setQuery(value);
    setIsOpen(true);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      performSearch(value);
    }, 300);
  };

  const handleResultClick = (result: SearchResult) => {
    setQuery('');
    setResults([]);
    setIsOpen(false);
    onResultSelect?.(result);
  };

  const handleClickOutside = (e: MouseEvent) => {
    if (!inputRef.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('.search-dropdown')) {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const groupedResults = {
    projects: results.filter((r) => r.type === 'project'),
    tasks: results.filter((r) => r.type === 'task'),
    teams: results.filter((r) => r.type === 'team'),
    users: results.filter((r) => r.type === 'user'),
  };

  return (
    <div className="search-box-wrapper">
      <div className="search-box-input-container">
        <i className="bi bi-search" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          placeholder={placeholder}
          value={query}
          onChange={handleInputChange}
          onFocus={() => query.length > 0 && setIsOpen(true)}
          className="search-box-input"
          aria-label="Search"
        />
        {query && (
          <button
            className="search-box-clear"
            onClick={() => {
              setQuery('');
              setResults([]);
              setIsOpen(false);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
          >
            <i className="bi bi-x-circle-fill" aria-hidden="true" />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="search-dropdown">
          {isLoading && (
            <div className="search-dropdown-loading">
              <i className="bi bi-hourglass-split" aria-hidden="true" />
              <span>Searching...</span>
            </div>
          )}

          {!isLoading && query.length < 2 && (
            <div className="search-dropdown-empty">
              <p className="search-dropdown-hint">Type at least 2 characters to search</p>
            </div>
          )}

          {!isLoading && query.length >= 2 && results.length === 0 && (
            <div className="search-dropdown-empty">
              <p className="search-dropdown-hint">No results found for &ldquo;{query}&rdquo;</p>
            </div>
          )}

          {!isLoading && results.length > 0 && (
            <div className="search-dropdown-content">
              {groupedResults.projects.length > 0 && (
                <div className="search-dropdown-section">
                  <div className="search-dropdown-section-title">Projects</div>
                  {groupedResults.projects.map((result) => (
                    <button
                      key={`project-${result.id}`}
                      className="search-result-item"
                      onClick={() => handleResultClick(result)}
                    >
                      <div className="search-result-icon">
                        <i className="bi bi-folder-fill" aria-hidden="true" />
                      </div>
                      <div className="search-result-content">
                        <div className="search-result-name">{result.name}</div>
                        {result.description && <div className="search-result-desc">{result.description}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {groupedResults.tasks.length > 0 && (
                <div className="search-dropdown-section">
                  <div className="search-dropdown-section-title">Tasks</div>
                  {groupedResults.tasks.map((result) => (
                    <button
                      key={`task-${result.id}`}
                      className="search-result-item"
                      onClick={() => handleResultClick(result)}
                    >
                      <div className="search-result-icon">
                        <i className="bi bi-check-square-fill" aria-hidden="true" />
                      </div>
                      <div className="search-result-content">
                        <div className="search-result-name">{result.name}</div>
                        {result.description && <div className="search-result-desc">{result.description}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {groupedResults.teams.length > 0 && (
                <div className="search-dropdown-section">
                  <div className="search-dropdown-section-title">Teams</div>
                  {groupedResults.teams.map((result) => (
                    <button
                      key={`team-${result.id}`}
                      className="search-result-item"
                      onClick={() => handleResultClick(result)}
                    >
                      <div className="search-result-icon">
                        <i className="bi bi-people-fill" aria-hidden="true" />
                      </div>
                      <div className="search-result-content">
                        <div className="search-result-name">{result.name}</div>
                        {result.description && <div className="search-result-desc">{result.description}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {groupedResults.users.length > 0 && (
                <div className="search-dropdown-section">
                  <div className="search-dropdown-section-title">Users</div>
                  {groupedResults.users.map((result) => (
                    <button
                      key={`user-${result.id}`}
                      className="search-result-item"
                      onClick={() => handleResultClick(result)}
                    >
                      <div className="search-result-icon">
                        {result.avatar_url ? (
                          <img src={result.avatar_url} alt={result.full_name} />
                        ) : (
                          <div className="search-result-avatar">{(result.full_name || 'U')[0]?.toUpperCase()}</div>
                        )}
                      </div>
                      <div className="search-result-content">
                        <div className="search-result-name">{result.full_name || result.email}</div>
                        {result.email && <div className="search-result-desc">{result.email}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
