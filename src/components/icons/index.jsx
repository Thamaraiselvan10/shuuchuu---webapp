import React, { forwardRef } from 'react';
import { SHAPES } from './shapes';

/*
 * Shuuchuu icons: our own soft-monoline set (rounded caps and joins, 24px grid, currentColor).
 * Drop-in for the icon API the app already uses: <Check size={18} strokeWidth={2} className="x" />.
 * Every icon is drawn in shapes.js; add one there and it is exported below by name.
 */
const DEFAULT_STROKE = 1.75;

const make = (name, markup) => {
    const Icon = forwardRef(({ size = 24, color = 'currentColor', strokeWidth = DEFAULT_STROKE, absoluteStrokeWidth = false, className = '', children, ...rest }, ref) => {
        const sw = absoluteStrokeWidth ? (Number(strokeWidth) * 24) / Number(size) : strokeWidth;
        return (
            <svg
                ref={ref} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
                fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"
                className={`app-icon app-icon-${name} ${className}`.trim()} aria-hidden={rest['aria-label'] || rest.title ? undefined : true} focusable="false"
                {...rest}
                dangerouslySetInnerHTML={{ __html: markup }}
            />
        );
    });
    Icon.displayName = name;
    return Icon;
};

const icons = Object.fromEntries(Object.entries(SHAPES).map(([name, markup]) => [name, make(name, markup)]));
export default icons;
export const ICON_NAMES = Object.keys(icons);

export const {
    AlertCircle, AlignLeft, Archive, ArchiveRestore, Armchair, ArrowDown, ArrowDownUp, ArrowLeft, ArrowRight, ArrowRightCircle, ArrowUp, ArrowUpRight,
    Baby, Backpack, BarChart3, Bell, BellOff, Bike, Bold, BookOpen, Bookmark, BookmarkCheck, Box, Brain, Briefcase,
    Calendar, CalendarCheck, CalendarClock, CalendarDays, CalendarPlus, CalendarX, Camera, Car, Check, CheckCircle, CheckCircle2, CheckSquare,
    ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUp, Circle, Clapperboard, Clock, Cloud, CloudOff, Code, Code2, Coffee, Coins, Copy, CornerDownLeft,
    Delete, Download, Droplets, Dumbbell, Eraser, ExternalLink, Eye, EyeOff, FileDown, FileText, Flag, Flame, Flower2, Folder, FolderOpen,
    Gamepad2, GanttChartSquare, Gift, Globe, GraduationCap, GripVertical, Hand, Heading1, Heading2, Heading3, Headphones, Heart, HeartPulse, HelpCircle, Highlighter, Home, Hourglass,
    Image, ImagePlus, Inbox, Italic, Kanban, KeyRound, Keyboard, Landmark, Layers, LayoutGrid, LayoutList, Leaf, LifeBuoy, Lightbulb, Link2, List, ListChecks, ListOrdered, ListPlus, ListTodo, Loader, LocateFixed, Lock, LogIn, LogOut,
    Mail, Maximize2, Menu, Mic, Minimize2, Minus, Monitor, Moon, MoreHorizontal, Mountain, Move, Music,
    Palette, ParkingCircle, PartyPopper, Pause, PawPrint, Pen, PenLine, PenTool, Pencil, Phone, Pin, PinOff, Plane, Play, Plus, Puzzle, Quote,
    Redo2, RefreshCcw, RefreshCw, Repeat, Rocket, RotateCcw, RotateCw, Search, Send, Settings, Settings2, Share2, ShieldAlert, ShieldCheck,
    ShoppingBag, ShoppingBasket, ShoppingCart, Shuffle, SkipForward, Sliders, SlidersHorizontal, Snowflake, Sparkles, Sprout, Square, Star, Sticker, StickyNote, Strikethrough, Sun, Sunrise, Sunset,
    Tag, Target, Timer, Trash2, Trees, Trophy, Type, Underline, Undo2, Upload, User, UserMinus, UserPlus, Users, Utensils,
    Volume2, VolumeX, Wallet, Wand2, Waves, Wifi, WifiOff, Wind, Wrench, X, Zap, ZoomIn, ZoomOut,
    Sickle, Hoe, WateringCan, Compost, Wheelbarrow, FlipHorizontal, Smile, Meh, Frown, Footprints, PhoneOff, Battery, BatteryLow, CloudSun, CloudRain, MessageCircle, Apple, MapPin, Sofa, PaintRoller, Bed, Table,
} = icons;
