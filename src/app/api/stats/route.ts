import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Check if user has admin privileges
    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: { role: true }
    })

    if (!user || !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    // Calculate admin statistics
    const [
      totalUsers,
      totalItems,
      totalDownloads,
      pendingItems,
      reportedItems,
      storageStats,
      activeUsers
    ] = await Promise.all([
      db.user.count(),
      db.item.count({ where: { status: 'APPROVED' } }),
      db.item.aggregate({ _sum: { downloads: true } }),
      db.item.count({ where: { status: 'PENDING' } }),
      db.item.count({ where: { status: 'REPORTED' } }),
      // Storage calculation would require additional logic
      { totalUsers: 0, totalDownloads: 0 },
      // Active users (registered in last 30 days)
      db.user.count({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          }
        }
      })
    ])

    return NextResponse.json({
      totalUsers,
      totalItems,
      totalDownloads: totalDownloads._sum.downloads || 0,
      pendingItems,
      reportedItems,
      totalRevenue: 0, // Would calculate from payments
      storageUsed: storageStats.totalDownloads * 1024 * 1024, // Estimate
      activeUsers
    })
  } catch (error) {
    console.error('Error fetching admin stats:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}