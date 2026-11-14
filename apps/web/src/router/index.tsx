import { createBrowserRouter, Navigate } from "react-router-dom";
// Import pages directly for now
import { GamesPage } from "../pages/GamesPage";
import { LoginPage } from "../pages/login-page";
import { PlayersPage } from "../pages/PlayersPage";
import { ProfilePage } from "../pages/ProfilePage";
import { RegisterPage } from "../pages/register-page";
import { SettingsPage } from "../pages/SettingsPage";
import { Home } from "../pages/Home";
import { RootLayout } from "../pages/RootLayout";
import { ProtectedLayout } from "../pages/ProtectedLayout";
import { LandingPage } from "../pages/LandingPage";
import { CreateGamePage } from "../pages/CreateGamePage";
import { GameDetailPage } from "../pages/GameDetailPage";
import { RankingPage } from "../pages/RankingPage";
import { AdminPage } from "../pages/AdminPage";
import { SettlementPage } from "../pages/SettlementPage";

export const router = createBrowserRouter([
	{
		path: "/",
		element: <RootLayout />,
		children: [
			{
				index: true,
				element: <LandingPage />,
			},
			{
				path: "login",
				element: <LoginPage />,
			},
			{
				path: "register",
				element: <RegisterPage />,
			},
		],
	},
	{
		path: "/app",
		element: <ProtectedLayout />,
		children: [
			{
				index: true,
				element: <Home />,
			},
			{
				path: "games",
				element: <GamesPage />,
			},
			{
				path: "games/create",
				element: <CreateGamePage />,
			},
			{
				path: "games/:gameId",
				element: <GameDetailPage />,
			},
			{
				path: "players",
				element: <PlayersPage />,
			},
			{
				path: "players/create",
				element: <Navigate to="/app/players" replace />,
			},
			{
				path: "profile",
				element: <ProfilePage />,
			},
			{
				path: "settings",
				element: <SettingsPage />,
			},
			{
				path: "ranking",
				element: <RankingPage />,
			},
			{
				path: "admin",
				element: <AdminPage />,
			},
			{
				path: "settlements",
				element: <SettlementPage />,
			},
		],
	},
]);
