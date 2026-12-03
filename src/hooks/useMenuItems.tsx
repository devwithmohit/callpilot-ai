import {
  LayoutDashboardIcon,
  UsersIcon,
  BookOpenIcon,
  HistoryIcon,
  LightbulbIcon,
  SparklesIcon,
  MessageSquareCodeIcon,
  AudioLinesIcon,
  CpuIcon,
  KeyboardIcon,
} from "lucide-react";

export const useMenuItems = () => {
  const menu: Array<{
    icon: any;
    label: string;
    href: string;
    count?: number;
  }> = [
    {
      icon: LayoutDashboardIcon,
      label: "Dashboard",
      href: "/dashboard",
    },
    {
      icon: UsersIcon,
      label: "Clients",
      href: "/clients",
    },
    {
      icon: BookOpenIcon,
      label: "My Playbook",
      href: "/playbook",
    },
    {
      icon: HistoryIcon,
      label: "Call History",
      href: "/chats",
    },
    {
      icon: LightbulbIcon,
      label: "Opportunities",
      href: "/opportunities",
    },
    {
      icon: SparklesIcon,
      label: "Communication Insights",
      href: "/insights",
    },
    {
      icon: MessageSquareCodeIcon,
      label: "System Prompts",
      href: "/system-prompts",
    },
    {
      icon: AudioLinesIcon,
      label: "Audio Settings",
      href: "/audio",
    },
    {
      icon: CpuIcon,
      label: "AI Providers",
      href: "/settings",
    },
    {
      icon: KeyboardIcon,
      label: "Shortcuts & Overlay",
      href: "/shortcuts",
    },
  ];

  const footerLinks: Array<{
    icon: any;
    title: string;
    link: string;
  }> = [];

  const footerItems: Array<{
    icon: any;
    label: string;
    href: string;
    action?: () => void;
  }> = [];

  return {
    menu,
    footerLinks,
    footerItems,
  };
};
