import { Bot, BookOpen, Box, Bug, Building2, Calendar, Camera, ChartColumn, Clock, CodeXml, Coffee, CreditCard, Crown, Database, DollarSign, Factory, FileText, Flag, FlaskConical, Gift, Globe, GraduationCap, Handshake, Hash, Headset, Heart, HeartPulse, House, KeyRound, Landmark, Lightbulb, ListChecks, Mail, Map, Megaphone, MessageCircle, Palette, PenLine, Phone, Plane, Puzzle, ReceiptText, Rocket, Scale, Settings, Shield, ShoppingBag, ShoppingCart, Sparkles, Star, Tag, Target, TrendingUp, TriangleAlert, Truck, UserPlus, Users, Utensils, Video, Wrench, type LucideIcon } from 'lucide-react'
import type { SignName } from '../../shared/signs'

export const DRAWN: Record<SignName, LucideIcon> = {
  hash: Hash, money: DollarSign, invoice: ReceiptText, card: CreditCard, bank: Landmark, growth: TrendingUp, chart: ChartColumn, deal: Handshake, cart: ShoppingCart, bag: ShoppingBag, tag: Tag, gift: Gift, megaphone: Megaphone, mail: Mail, phone: Phone, support: Headset,
  chat: MessageCircle, coffee: Coffee, people: Users, hire: UserPlus, health: HeartPulse, heart: Heart, calendar: Calendar, clock: Clock, tasks: ListChecks, map: Map, target: Target, flag: Flag, crown: Crown, idea: Lightbulb, rocket: Rocket, star: Star, sparkles: Sparkles, bot: Bot, code: CodeXml, bug: Bug, database: Database,
  shield: Shield, key: KeyRound, palette: Palette, pen: PenLine, camera: Camera, video: Video, book: BookOpen, school: GraduationCap, file: FileText, legal: Scale, box: Box, truck: Truck, factory: Factory, wrench: Wrench, gear: Settings, home: House, building: Building2, globe: Globe, plane: Plane, food: Utensils, puzzle: Puzzle, alert: TriangleAlert, science: FlaskConical
}
/** A team chat's symbol, drawn in one line like every other icon in the app. */
export const Sign = ({ name, size }: { name: SignName; size: number }) => { const Drawn = DRAWN[name]; return <Drawn size={size} strokeWidth={size < 16 ? 2 : 1.7} aria-hidden="true" data-sign={name} /> }
