import { useEffect, useState } from 'react';
import { AdminAuthGate } from './components/AdminAuthGate';
import { TopBar, type AppPage } from './components/TopBar';
import { useBingoGame } from './hooks/useBingoGame';
import { generateRandomCardGrid, type BingoGrid } from './lib/bingo';
import { playBallChime } from './lib/sound';
import { AdminPage } from './pages/AdminPage';
import { CheckerPage } from './pages/CheckerPage';

function getPageFromPath(pathname: string): AppPage {
  return pathname.startsWith('/admin') ? 'admin' : 'checker';
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>(() =>
    getPageFromPath(window.location.pathname)
  );
  const [soundEnabled, setSoundEnabled] = useState(true);

  const {
    gameState,
    loading,
    error,
    authState,
    activeSessions,
    loginWithCredentials,
    loginWithGoogle,
    registerAdminCredentials,
    sendAdminPasswordReset,
    resendVerificationEmail,
    reloadAdminVerification,
    retryAdminSession,
    changeAdminPassword,
    logoutAdmin,
    revokeDeviceSession,
    authorizeDeviceSession,
    removeDeviceSession,
    revokeAllOtherSessions,
    drawBall,
    toggleNumber,
    undoLastCall,
    resetRound,
    updateSettings,
    generateCards,
    generateBulkCards,
    importCardsBatch,
    saveCard,
    deleteCard,
    submitClaim,
    resolveClaim,
    clearClaims,
    clearCards,
    deleteTargetCards,
    listDelegatedAdmins,
    addDelegatedAdmin,
    removeDelegatedAdmin,
  } = useBingoGame();

  const [activeCardId, setActiveCardId] = useState<string>('CARD-101');
  const [activeGrid, setActiveGrid] = useState<BingoGrid>(() =>
    generateRandomCardGrid(101 * 7919 + 42)
  );
  const [cardInitializedFromServer, setCardInitializedFromServer] = useState(false);
  const [inspectTrigger, setInspectTrigger] = useState(0);

  // Sync initial selected card with Firestore's first registered card once loaded
  useEffect(() => {
    if (!loading && !cardInitializedFromServer && gameState.cards.length > 0) {
      const first = gameState.cards[0];
      setActiveCardId(first.id);
      setActiveGrid(first.grid);
      setCardInitializedFromServer(true);
    }
  }, [loading, cardInitializedFromServer, gameState.cards]);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPage(getPageFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (page: AppPage) => {
    const targetPath = page === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCard = (cardId: string, grid: BingoGrid) => {
    setActiveCardId(cardId);
    setActiveGrid(grid);
  };

  const handleInspectFromAdmin = (cardId: string, grid: BingoGrid) => {
    setActiveCardId(cardId);
    setActiveGrid(grid);
    setInspectTrigger((n) => n + 1);
    navigateTo('checker');
  };

  const isAdminUnlocked = currentPage === 'admin' && authState.authenticated;

  const handleTopBarPrimaryAction = () => {
    if (isAdminUnlocked) {
      void drawBall().then((drawn) => {
        if (drawn !== null && soundEnabled) {
          playBallChime();
        }
      });
    } else if (currentPage === 'admin') {
      navigateTo('checker');
    } else {
      navigateTo('admin');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#141923]">
      <TopBar
        currentPage={currentPage}
        onNavigate={navigateTo}
        showAdminNav={authState.authenticated}
        primaryActionLabel={
          isAdminUnlocked
            ? gameState.calledNumbers.length >= 75
              ? 'Board Full'
              : 'Draw Ball'
            : currentPage === 'admin'
              ? 'Card Checker'
              : authState.authenticated
                ? 'Admin Control'
                : 'Admin Login'
        }
        primaryActionVariant={
          currentPage === 'checker' && !authState.authenticated ? 'secondary' : 'primary'
        }
        onPrimaryAction={handleTopBarPrimaryAction}
        primaryActionDisabled={isAdminUnlocked && gameState.calledNumbers.length >= 75}
      />

      {(error || authState.sessionError) && (
        <div className="mx-auto mt-4 max-w-[1280px] px-4 sm:px-6">
          <div className="rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#DC2626]">
            Firestore notice: {error || authState.sessionError}
          </div>
        </div>
      )}

      {currentPage === 'checker' ? (
        <CheckerPage
          gameState={gameState}
          activeCardId={activeCardId}
          activeGrid={activeGrid}
          isSignedIn={authState.signedIn && authState.emailVerified}
          onSelectCard={handleSelectCard}
          onUpdateGrid={setActiveGrid}
          onSubmitClaim={submitClaim}
          inspectTrigger={inspectTrigger}
        />
      ) : authState.authenticated ? (
        <AdminPage
          gameState={gameState}
          authState={authState}
          activeSessions={activeSessions}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onDrawBall={drawBall}
          onToggleNumber={toggleNumber}
          onUndoLastCall={undoLastCall}
          onResetRound={resetRound}
          onUpdateSettings={updateSettings}
          onGenerateCards={generateCards}
          onGenerateBulkCards={generateBulkCards}
          onImportCardsBatch={importCardsBatch}
          onSaveCard={saveCard}
          onDeleteCard={deleteCard}
          onResolveClaim={resolveClaim}
          onClearClaims={clearClaims}
          onClearCards={clearCards}
          onDeleteTargetCards={deleteTargetCards}
          onInspectCard={handleInspectFromAdmin}
          onLogout={logoutAdmin}
          onRevokeSession={revokeDeviceSession}
          onAuthorizeSession={authorizeDeviceSession}
          onRemoveSession={removeDeviceSession}
          onRevokeAllOtherSessions={revokeAllOtherSessions}
          onListDelegatedAdmins={listDelegatedAdmins}
          onAddDelegatedAdmin={addDelegatedAdmin}
          onRemoveDelegatedAdmin={removeDelegatedAdmin}
          onChangePassword={changeAdminPassword}
          onSendPasswordReset={sendAdminPasswordReset}
        />
      ) : (
        <AdminAuthGate
          authState={authState}
          onLoginWithCredentials={loginWithCredentials}
          onLoginWithGoogle={loginWithGoogle}
          onRegisterCredentials={registerAdminCredentials}
          onSendPasswordReset={sendAdminPasswordReset}
          onResendVerification={resendVerificationEmail}
          onReloadVerification={reloadAdminVerification}
          onRetrySession={retryAdminSession}
          onLogout={logoutAdmin}
          onReturnToChecker={() => navigateTo('checker')}
        />
      )}
    </div>
  );
}
