export type SourceFile = { path: string; lang: string; note: string; code: string };

export const CS_FILES: SourceFile[] = [
  {
    path: "README.md",
    lang: "md",
    note: "Repository readme — what the system is, credentials, and the run order.",
    code: `# Mini Market Management System

Windows desktop application (C# / Windows Forms) + SQL Server backend.
One login portal, three role-based workspaces: Shop Owner (admin), Customer, Delivery Company.

## Requirements
- Windows 10/11
- Visual Studio 2022 (any edition) OR VS Code + .NET SDK 8.0
- SQL Server 2019+ (Express is fine) and SQL Server Management Studio

## First run
1. Open SSMS, connect to your server, then run Database/MiniMarket.sql.
   It creates Users, Products, Orders, OrderDetails, Payments and inserts demo data.
2. Put your connection string in App.config (or change it in Data/Db.cs).
3. Press F5 in Visual Studio, or run the VS Code tasks described below.

## Demo accounts  (role must match the dropdown)
| Role        | Username  | Password   |
|-------------|-----------|------------|
| Shop Owner  | owner     | owner123   |
| Customer    | amelia    | demo1234   |
| Delivery    | swiftcart | demo1234   |

## Repository layout
    MiniMarketManagement/
    |-- MiniMarket.sln
    |-- MiniMarket.csproj
    |-- Program.cs
    |-- App.config
    |-- Data/Db.cs
    |-- Models/Models.cs
    |-- Forms/LoginForm.cs
    |-- Forms/ShopOwnerDashboard.cs
    |-- Forms/CustomerDashboard.cs
    |-- Forms/DeliveryDashboard.cs
    |-- Database/MiniMarket.sql
    |-- .vscode/launch.json
    |-- .vscode/tasks.json
    |-- .gitignore
    |-- README.md

## Notes
- Passwords are stored as SHA-256 hashes (Convert.ToHexString(SHA256.HashData(...))).
- Stock is deducted inside a SqlTransaction at checkout and re-added if an order is
  rejected or cancelled by the customer.
`,
  },
  {
    path: "MiniMarket.csproj",
    lang: "xml",
    note: "SDK-style project targeting .NET 8 Windows, with System.Data.SqlClient.",
    code: `<Project Sdk="Microsoft.NET.Sdk">

  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>net8.0-windows</TargetFramework>
    <UseWindowsForms>true</UseWindowsForms>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <AssemblyName>MiniMarket</AssemblyName>
    <RootNamespace>MiniMarket</RootNamespace>
    <ApplicationManifest>app.manifest</ApplicationManifest>
  </PropertyGroup>

  <ItemGroup>
    <PackageReference Include="System.Data.SqlClient" Version="4.8.6" />
  </ItemGroup>

</Project>
`,
  },
  {
    path: "Program.cs",
    lang: "csharp",
    note: "Application entry point — boots the unified login portal.",
    code: `using System;
using System.Windows.Forms;
using MiniMarket.Forms;

namespace MiniMarket
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.SetHighDpiMode(HighDpiMode.SystemAware);

            try
            {
                Application.Run(new LoginForm());
            }
            catch (Exception ex)
            {
                MessageBox.Show("Fatal error:" + Environment.NewLine + ex.Message,
                    "Mini Market", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }
}
`,
  },
  {
    path: "Data/Db.cs",
    lang: "csharp",
    note: "ADO.NET helper: connection, parameterised queries, and the checkout transaction.",
    code: `using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.Security.Cryptography;
using System.Text;

namespace MiniMarket.Data
{
    /// <summary>Central SQL Server access. Everything goes through here.</summary>
    public static class Db
    {
        // Change server / database / credentials to match your machine.
        public const string ConnectionString =
            "Server=.\\\\SQLEXPRESS;Database=MiniMarketDB;Trusted_Connection=True;TrustServerCertificate=True;";

        public static SqlConnection Open()
        {
            var cn = new SqlConnection(ConnectionString);
            cn.Open();
            return cn;
        }

        public static string Sha256(string input)
        {
            byte[] hash = SHA256.HashData(Encoding.UTF8.GetBytes("mmms::" + input));
            return Convert.ToHexString(hash);
        }

        public static DataTable Query(string sql, params (string name, object value)[] args)
        {
            using var cn = Open();
            using var cmd = new SqlCommand(sql, cn);
            foreach (var a in args) cmd.Parameters.AddWithValue(a.name, a.value ?? DBNull.Value);
            using var rd = cmd.ExecuteReader();
            var dt = new DataTable();
            dt.Load(rd);
            return dt;
        }

        public static object Scalar(string sql, params (string name, object value)[] args)
        {
            using var cn = Open();
            using var cmd = new SqlCommand(sql, cn);
            foreach (var a in args) cmd.Parameters.AddWithValue(a.name, a.value ?? DBNull.Value);
            return cmd.ExecuteScalar() ?? 0;
        }

        public static int Execute(string sql, params (string name, object value)[] args)
        {
            using var cn = Open();
            using var cmd = new SqlCommand(sql, cn);
            foreach (var a in args) cmd.Parameters.AddWithValue(a.name, a.value ?? DBNull.Value);
            return cmd.ExecuteNonQuery();
        }

        /// <summary>
        /// Places an order: validates stock, writes Orders + OrderDetails + Payments
        /// and deducts product stock, all inside one transaction.
        /// </summary>
        public static int PlaceOrder(int customerId, string address, string phone, string paymentMethod,
            List<(int productId, int qty)> lines, out decimal total)
        {
            using var cn = Open();
            using var tx = cn.BeginTransaction();
            total = 0m;
            try
            {
                var detail = new List<(int productId, int qty, decimal unit, decimal sub)>();

                foreach (var l in lines)
                {
                    decimal unit;
                    int stock;
                    using (var cmd = new SqlCommand(
                        "SELECT Price, StockQuantity FROM Products WITH (UPDLOCK) WHERE ProductID = @id", cn, tx))
                    {
                        cmd.Parameters.AddWithValue("@id", l.productId);
                        using var rd = cmd.ExecuteReader();
                        if (!rd.Read()) throw new Exception("A product in the cart no longer exists.");
                        unit = (decimal)rd[0];
                        stock = (int)rd[1];
                    }
                    if (stock < l.qty)
                        throw new Exception("Only " + stock + " unit(s) left in stock.");

                    detail.Add((l.productId, l.qty, unit, unit * l.qty));
                    total += unit * l.qty;
                }

                total += 2.50m; // delivery fee

                int orderId;
                using (var cmd = new SqlCommand(
                    @"INSERT INTO Orders(CustomerID, OrderDate, TotalAmount, PaymentMethod, OrderStatus, DeliveryAddress, Phone)
                      VALUES(@c, GETDATE(), @t, @p, 'Pending', @a, @ph); SELECT SCOPE_IDENTITY();", cn, tx))
                {
                    cmd.Parameters.AddWithValue("@c", customerId);
                    cmd.Parameters.AddWithValue("@t", total);
                    cmd.Parameters.AddWithValue("@p", paymentMethod);
                    cmd.Parameters.AddWithValue("@a", address);
                    cmd.Parameters.AddWithValue("@ph", phone);
                    orderId = Convert.ToInt32(cmd.ExecuteScalar());
                }

                foreach (var d in detail)
                {
                    using var cmd = new SqlCommand(
                        @"INSERT INTO OrderDetails(OrderID, ProductID, Quantity, UnitPrice, SubTotal)
                          VALUES(@o, @p, @q, @u, @s);
                          UPDATE Products SET StockQuantity = StockQuantity - @q WHERE ProductID = @p;", cn, tx);
                    cmd.Parameters.AddWithValue("@o", orderId);
                    cmd.Parameters.AddWithValue("@p", d.productId);
                    cmd.Parameters.AddWithValue("@q", d.qty);
                    cmd.Parameters.AddWithValue("@u", d.unit);
                    cmd.Parameters.AddWithValue("@s", d.sub);
                    cmd.ExecuteNonQuery();
                }

                using (var cmd = new SqlCommand(
                    @"INSERT INTO Payments(OrderID, AmountPaid, PaymentStatus, TransactionDate)
                      VALUES(@o, @a, @s, GETDATE());", cn, tx))
                {
                    cmd.Parameters.AddWithValue("@o", orderId);
                    cmd.Parameters.AddWithValue("@a", total);
                    cmd.Parameters.AddWithValue("@s", paymentMethod == "Cash on Delivery" ? "Due on delivery" : "Paid");
                    cmd.ExecuteNonQuery();
                }

                tx.Commit();
                return orderId;
            }
            catch
            {
                tx.Rollback();
                throw;
            }
        }

        /// <summary>Re-stocks an order when it is rejected or cancelled.</summary>
        public static void ReturnStock(int orderId)
        {
            using var cn = Open();
            using var tx = cn.BeginTransaction();
            try
            {
                using var cmd = new SqlCommand(
                    @"UPDATE p SET p.StockQuantity = p.StockQuantity + d.Quantity
                      FROM OrderDetails d JOIN Products p ON p.ProductID = d.ProductID
                      WHERE d.OrderID = @o;
                      UPDATE Payments SET PaymentStatus='Refunded' WHERE OrderID=@o;", cn, tx);
                cmd.Parameters.AddWithValue("@o", orderId);
                cmd.ExecuteNonQuery();
                tx.Commit();
            }
            catch { tx.Rollback(); throw; }
        }
    }
}
`,
  },
  {
    path: "Forms/LoginForm.cs",
    lang: "csharp",
    note: "Unified portal: username, password, role selector, registration dialog, RBAC routing.",
    code: `using System;
using System.Data;
using System.Windows.Forms;
using MiniMarket.Data;

namespace MiniMarket.Forms
{
    public class LoginForm : Form
    {
        private readonly TextBox txtUser = new TextBox();
        private readonly TextBox txtPass = new TextBox();
        private readonly ComboBox cboRole = new ComboBox();
        private readonly Button btnLogin = new Button();
        private readonly LinkLabel lnkRegister = new LinkLabel();

        public LoginForm()
        {
            Text = "Mini Market Management System — Sign in";
            Size = new System.Drawing.Size(460, 400);
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            BackColor = System.Drawing.Color.FromArgb(244, 239, 228);

            var title = new Label
            {
                Text = "MINI MARKET",
                Font = new System.Drawing.Font("Arial Black", 20F),
                ForeColor = System.Drawing.Color.FromArgb(224, 69, 28),
                AutoSize = true,
                Location = new System.Drawing.Point(40, 28)
            };
            var sub = new Label
            {
                Text = "Management System  ·  one portal, three workspaces",
                Font = new System.Drawing.Font("Consolas", 9F),
                ForeColor = System.Drawing.Color.FromArgb(138, 130, 114),
                AutoSize = true,
                Location = new System.Drawing.Point(42, 66)
            };

            AddLabel("USERNAME / EMAIL", 110);
            txtUser.Location = new System.Drawing.Point(42, 130);
            txtUser.Width = 360;

            AddLabel("PASSWORD", 170);
            txtPass.Location = new System.Drawing.Point(42, 190);
            txtPass.Width = 360;
            txtPass.UseSystemPasswordChar = true;

            AddLabel("ROLE", 230);
            cboRole.Location = new System.Drawing.Point(42, 250);
            cboRole.Width = 360;
            cboRole.DropDownStyle = ComboBoxStyle.DropDownList;
            cboRole.Items.AddRange(new object[] { "Customer", "Shop Owner", "Delivery Company" });
            cboRole.SelectedIndex = 0;

            btnLogin.Text = "SIGN IN";
            btnLogin.Location = new System.Drawing.Point(42, 295);
            btnLogin.Width = 250;
            btnLogin.Height = 36;
            btnLogin.BackColor = System.Drawing.Color.FromArgb(224, 69, 28);
            btnLogin.ForeColor = System.Drawing.Color.White;
            btnLogin.FlatStyle = FlatStyle.Flat;
            btnLogin.Click += OnLogin;

            lnkRegister.Text = "Create a customer / delivery account";
            lnkRegister.Location = new System.Drawing.Point(42, 340);
            lnkRegister.AutoSize = true;
            lnkRegister.LinkClicked += (s, e) => new RegisterForm().ShowDialog(this);

            Controls.AddRange(new Control[] { title, sub, txtUser, txtPass, cboRole, btnLogin, lnkRegister });
        }

        private void AddLabel(string text, int y)
        {
            var l = new Label
            {
                Text = text,
                Font = new System.Drawing.Font("Consolas", 8F),
                ForeColor = System.Drawing.Color.FromArgb(138, 130, 114),
                AutoSize = true,
                Location = new System.Drawing.Point(42, y)
            };
            Controls.Add(l);
        }

        private void OnLogin(object sender, EventArgs e)
        {
            string role = cboRole.SelectedItem.ToString() switch
            {
                "Shop Owner" => "owner",
                "Delivery Company" => "delivery",
                _ => "customer"
            };

            string sql = @"SELECT UserID, FullName, Username, Role, Phone, Address, Status
                           FROM Users
                           WHERE Username = @u AND Password = @p AND Role = @r";
            DataTable dt = Db.Query(sql,
                ("@u", txtUser.Text.Trim().ToLower()),
                ("@p", Db.Sha256(txtPass.Text)),
                ("@r", role));

            if (dt.Rows.Count == 0)
            {
                MessageBox.Show("Credentials not recognised for the " + cboRole.SelectedItem + " role.",
                    "Access denied", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            var row = dt.Rows[0];
            if ((string)row["Status"] == "suspended")
            {
                MessageBox.Show("This account has been suspended.", "Access denied");
                return;
            }
            if (role == "delivery" && (string)row["Status"] == "pending")
            {
                MessageBox.Show("Delivery account awaiting shop owner approval.", "Pending approval");
                return;
            }

            int userId = (int)row["UserID"];

            // -------- Role based access control: route to the matching workspace --------
            Form next = role switch
            {
                "owner" => new ShopOwnerDashboard(userId, (string)row["FullName"]),
                "delivery" => new DeliveryDashboard(userId, (string)row["FullName"]),
                _ => new CustomerDashboard(userId, (string)row["FullName"])
            };

            Hide();
            next.FormClosed += (s, e) => Show();
            next.Show();
        }
    }
}
`,
  },
  {
    path: "Forms/ShopOwnerDashboard.cs",
    lang: "csharp",
    note: "Admin workspace: KPIs, product CRUD, order approval, rider dispatch, reports, user oversight.",
    code: `using System;
using System.Data;
using System.Windows.Forms;
using MiniMarket.Data;

namespace MiniMarket.Forms
{
    public class ShopOwnerDashboard : Form
    {
        private readonly int _userId;
        private readonly TabControl tabs = new TabControl();
        private readonly DataGridView gvProducts = new DataGridView();
        private readonly DataGridView gvOrders = new DataGridView();
        private readonly DataGridView gvSales = new DataGridView();
        private readonly DataGridView gvUsers = new DataGridView();
        private readonly Label lblRevenue = new Label();
        private readonly Label lblLow = new Label();
        private readonly Label lblPending = new Label();
        private readonly Label lblPartners = new Label();
        private readonly DateTimePicker dtFrom = new DateTimePicker();
        private readonly DateTimePicker dtTo = new DateTimePicker();
        private readonly ComboBox cboCategory = new ComboBox();

        public ShopOwnerDashboard(int userId, string fullName)
        {
            Text = "Mini Market — Shop Owner / " + fullName;
            Size = new System.Drawing.Size(1280, 800);
            StartPosition = FormStartPosition.CenterScreen;

            BuildShell();
            RefreshAll();
        }

        private void BuildShell()
        {
            // ---------- KPI band ----------
            var panel = new Panel { Dock = DockStyle.Top, Height = 110, BackColor = System.Drawing.Color.FromArgb(23, 21, 15) };
            panel.Controls.Add(Kpi("TOTAL REVENUE (TODAY)", lblRevenue, 20));
            panel.Controls.Add(Kpi("ACTIVE PRODUCTS", lblLow, 300));
            panel.Controls.Add(Kpi("PENDING ORDERS", lblPending, 560));
            panel.Controls.Add(Kpi("ACTIVE DELIVERY PARTNERS", lblPartners, 820));
            Controls.Add(panel);

            // ---------- tabs ----------
            tabs.Dock = DockStyle.Fill;
            tabs.TabPages.Add(BuildDashboardTab());
            tabs.TabPages.Add(BuildProductsTab());
            tabs.TabPages.Add(BuildOrdersTab());
            tabs.TabPages.Add(BuildDispatchTab());
            tabs.TabPages.Add(BuildReportsTab());
            tabs.TabPages.Add(BuildUsersTab());
            Controls.Add(tabs);
        }

        private Label Kpi(string caption, Label value, int x)
        {
            var c = new Label
            {
                Text = caption,
                ForeColor = System.Drawing.Color.FromArgb(138, 130, 114),
                Font = new System.Drawing.Font("Consolas", 8F),
                AutoSize = true,
                Location = new System.Drawing.Point(x, 22)
            };
            value.Font = new System.Drawing.Font("Arial Black", 22F);
            value.ForeColor = System.Drawing.Color.FromArgb(244, 239, 228);
            value.AutoSize = true;
            value.Location = new System.Drawing.Point(x, 48);
            var wrap = new Panel();
            wrap.Controls.Add(c);
            wrap.Controls.Add(value);
            wrap.Location = new System.Drawing.Point(0, 0);
            return wrap;
        }

        private TabPage BuildDashboardTab()
        {
            var page = new TabPage("Dashboard");
            gvSales.Dock = DockStyle.Fill;
            gvSales.ReadOnly = true;
            gvSales.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill;
            gvSales.DataSource = Db.Query(@"
                SELECT TOP 20 o.OrderID, u.FullName AS Customer, o.OrderDate,
                       o.TotalAmount, o.PaymentMethod, o.OrderStatus
                FROM Orders o JOIN Users u ON u.UserID = o.CustomerID
                ORDER BY o.OrderDate DESC");
            page.Controls.Add(gvSales);
            return page;
        }

        // ------------------------------------------------------------------ PRODUCTS
        private TabPage BuildProductsTab()
        {
            var page = new TabPage("Products && Inventory");
            var bar = new Panel { Dock = DockStyle.Top, Height = 44 };

            Button Add(string text, int x, EventHandler onClick)
            {
                var b = new Button { Text = text, Location = new System.Drawing.Point(x, 8), Width = 110 };
                b.Click += onClick;
                bar.Controls.Add(b);
                return b;
            }

            Add("ADD PRODUCT", 10, (s, e) => EditProduct(0));
            Add("EDIT / RESTOCK", 130, (s, e) =>
            {
                if (gvProducts.CurrentRow != null)
                    EditProduct(Convert.ToInt32(gvProducts.CurrentRow.Cells["ProductID"].Value));
            });
            Add("DISCONTINUE", 260, (s, e) =>
            {
                if (gvProducts.CurrentRow == null) return;
                int id = Convert.ToInt32(gvProducts.CurrentRow.Cells["ProductID"].Value);
                if (MessageBox.Show("Discontinue this product?", "Confirm",
                        MessageBoxButtons.YesNo) == DialogResult.Yes)
                {
                    Db.Execute("UPDATE Products SET Active=0 WHERE ProductID=@id", ("@id", id));
                    RefreshProducts();
                }
            });

            gvProducts.Dock = DockStyle.Fill;
            gvProducts.ReadOnly = true;
            gvProducts.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
            gvProducts.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill;

            page.Controls.Add(gvProducts);
            page.Controls.Add(bar);
            RefreshProducts();
            return page;
        }

        private void EditProduct(int productId)
        {
            using var dlg = new ProductDialog(productId);
            if (dlg.ShowDialog(this) == DialogResult.OK) RefreshProducts();
        }

        // ------------------------------------------------------------------ ORDERS
        private TabPage BuildOrdersTab()
        {
            var page = new TabPage("Order Management");
            var bar = new Panel { Dock = DockStyle.Top, Height = 44 };

            var btnOk = new Button { Text = "CONFIRM", Location = new System.Drawing.Point(10, 8), Width = 110 };
            btnOk.Click += (s, e) => SetStatus("Confirmed");
            var btnNo = new Button { Text = "REJECT", Location = new System.Drawing.Point(130, 8), Width = 110 };
            btnNo.Click += (s, e) => SetStatus("Rejected");

            bar.Controls.Add(btnOk);
            bar.Controls.Add(btnNo);

            gvOrders.Dock = DockStyle.Fill;
            gvOrders.ReadOnly = true;
            gvOrders.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
            gvOrders.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill;

            page.Controls.Add(gvOrders);
            page.Controls.Add(bar);
            return page;
        }

        private void SetStatus(string status)
        {
            if (gvOrders.CurrentRow == null) return;
            int id = Convert.ToInt32(gvOrders.CurrentRow.Cells["OrderID"].Value);

            if (status == "Confirmed")
            {
                // verify stock is still sufficient before approving
                DataTable missing = Db.Query(@"
                    SELECT p.ProductName, p.StockQuantity, d.Quantity
                    FROM OrderDetails d JOIN Products p ON p.ProductID = d.ProductID
                    WHERE d.OrderID = @o AND p.StockQuantity < d.Quantity", ("@o", id));
                if (missing.Rows.Count > 0)
                {
                    MessageBox.Show("Insufficient stock:" + Environment.NewLine +
                        string.Join(Environment.NewLine,
                            missing.AsEnumerable().Select(r =>
                                r.Field<string>("ProductName") + " — need " +
                                r.Field<int>("Quantity") + ", have " +
                                r.Field<int>("StockQuantity"))),
                        "Cannot confirm", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
            }

            Db.Execute("UPDATE Orders SET OrderStatus=@s WHERE OrderID=@id", ("@s", status), ("@id", id));
            if (status == "Rejected") Db.ReturnStock(id);
            RefreshAll();
        }

        // ------------------------------------------------------------------ DISPATCH
        private TabPage BuildDispatchTab()
        {
            var page = new TabPage("Delivery Assignment");
            var bar = new Panel { Dock = DockStyle.Top, Height = 44 };

            var btnAssign = new Button { Text = "ASSIGN SELECTED", Location = new System.Drawing.Point(10, 8), Width = 150 };
            btnAssign.Click += (s, e) =>
            {
                if (gvOrders.CurrentRow == null) return;
                int orderId = Convert.ToInt32(gvOrders.CurrentRow.Cells["OrderID"].Value);

                DataTable riders = Db.Query(
                    "SELECT UserID, Company FROM Users WHERE Role='delivery' AND Status='active' AND Available=1");
                if (riders.Rows.Count == 0)
                {
                    MessageBox.Show("No delivery company is currently available.");
                    return;
                }

                using var pick = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 260 };
                foreach (DataRow r in riders.Rows)
                    pick.Items.Add(r["Company"] + " (#" + r["UserID"] + ")");
                pick.SelectedIndex = 0;

                var dlg = new Form { Text = "Assign rider", Width = 340, Height = 140 };
                dlg.Controls.Add(pick);
                var ok = new Button { Text = "ASSIGN", Dock = DockStyle.Bottom };
                ok.Click += (s2, e2) =>
                {
                    int riderId = Convert.ToInt32(
                        riders.Rows[pick.SelectedIndex]["UserID"]);
                    Db.Execute("UPDATE Orders SET DeliveryID=@d WHERE OrderID=@o",
                        ("@d", riderId), ("@o", orderId));
                    dlg.Close();
                    RefreshAll();
                };
                dlg.Controls.Add(ok);
                dlg.ShowDialog(this);
            };
            bar.Controls.Add(btnAssign);

            var split = new SplitContainer { Dock = DockStyle.Fill, Orientation = Orientation.Horizontal };
            split.Panel1.Controls.Add(gvOrders);
            split.Panel2.Controls.Add(BuildRiderList());
            page.Controls.Add(split);
            page.Controls.Add(bar);
            return page;
        }

        private DataGridView BuildRiderList()
        {
            var gv = new DataGridView { Dock = DockStyle.Fill, ReadOnly = true };
            gv.DataSource = Db.Query(@"
                SELECT u.Company, u.FullName AS Rider, u.Phone, u.Available, u.Status,
                       (SELECT COUNT(*) FROM Orders o
                         WHERE o.DeliveryID = u.UserID AND o.OrderStatus NOT IN ('Delivered','Rejected','Cancelled'))
                       AS ActiveJobs
                FROM Users u WHERE u.Role='delivery'");
            return gv;
        }

        // ------------------------------------------------------------------ REPORTS
        private TabPage BuildReportsTab()
        {
            var page = new TabPage("Sales Reports");
            var bar = new Panel { Dock = DockStyle.Top, Height = 44 };
            dtFrom.Value = DateTime.Today.AddDays(-30);
            dtTo.Value = DateTime.Today;
            cboCategory.Items.AddRange(new object[] { "All", "Groceries", "Dairy", "Snacks", "Beverages" });
            cboCategory.SelectedIndex = 0;
            dtFrom.Location = new System.Drawing.Point(10, 10);
            dtTo.Location = new System.Drawing.Point(160, 10);
            cboCategory.Location = new System.Drawing.Point(310, 10);
            var btn = new Button { Text = "GENERATE", Location = new System.Drawing.Point(470, 8), Width = 110 };
            btn.Click += (s, e) => RefreshReport();
            bar.Controls.Add(dtFrom);
            bar.Controls.Add(dtTo);
            bar.Controls.Add(cboCategory);
            bar.Controls.Add(btn);

            gvSales.Dock = DockStyle.Fill;
            gvSales.ReadOnly = true;
            page.Controls.Add(gvSales);
            page.Controls.Add(bar);
            return page;
        }

        private void RefreshReport()
        {
            string categoryClause = cboCategory.SelectedIndex <= 0 ? "" :
                " AND EXISTS (SELECT 1 FROM OrderDetails d JOIN Products p ON p.ProductID=d.ProductID " +
                "WHERE d.OrderID = o.OrderID AND p.Category = @cat)";

            string sql = @"SELECT o.OrderID, o.OrderDate, u.FullName AS Customer,
                              o.TotalAmount, o.PaymentMethod, o.OrderStatus
                           FROM Orders o JOIN Users u ON u.UserID = o.CustomerID
                           WHERE CAST(o.OrderDate AS DATE) BETWEEN @from AND @to" + categoryClause +
                         " ORDER BY o.OrderDate DESC";

            var args = new System.Collections.Generic.List<(string, object)>
            {
                ("@from", dtFrom.Value.Date), ("@to", dtTo.Value.Date)
            };
            if (cboCategory.SelectedIndex > 0) args.Add(("@cat", cboCategory.SelectedItem.ToString()));

            gvSales.DataSource = Db.Query(sql, args.ToArray());

            decimal total = 0;
            foreach (DataRow r in ((DataTable)gvSales.DataSource).Rows)
                total += Convert.ToDecimal(r["TotalAmount"]);
            MessageBox.Show("Report generated." + Environment.NewLine +
                "Transactions: " + ((DataTable)gvSales.DataSource).Rows.Count +
                Environment.NewLine + "Gross: " + total.ToString("C"),
                "Sales report");
        }

        // ------------------------------------------------------------------ USERS
        private TabPage BuildUsersTab()
        {
            var page = new TabPage("User Oversight");
            var bar = new Panel { Dock = DockStyle.Top, Height = 44 };

            var approve = new Button { Text = "APPROVE PARTNER", Location = new System.Drawing.Point(10, 8), Width = 150 };
            approve.Click += (s, e) => SetPartnerStatus("active");
            var suspend = new Button { Text = "SUSPEND", Location = new System.Drawing.Point(170, 8), Width = 110 };
            suspend.Click += (s, e) => SetPartnerStatus("suspended");
            bar.Controls.Add(approve);
            bar.Controls.Add(suspend);

            gvUsers.Dock = DockStyle.Fill;
            gvUsers.ReadOnly = true;
            gvUsers.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
            page.Controls.Add(gvUsers);
            page.Controls.Add(bar);
            return page;
        }

        private void SetPartnerStatus(string status)
        {
            if (gvUsers.CurrentRow == null) return;
            int id = Convert.ToInt32(gvUsers.CurrentRow.Cells["UserID"].Value);
            Db.Execute("UPDATE Users SET Status=@s WHERE UserID=@id AND Role='delivery'",
                ("@s", status), ("@id", id));
            RefreshAll();
        }

        private void RefreshProducts()
        {
            gvProducts.DataSource = Db.Query(
                "SELECT ProductID, ProductName, Category, Price, StockQuantity, ExpiryDate, Threshold " +
                "FROM Products WHERE Active=1 ORDER BY Category, ProductName");
        }

        private void RefreshAll()
        {
            RefreshProducts();
            gvOrders.DataSource = Db.Query(@"
                SELECT o.OrderID, u.FullName AS Customer, o.OrderDate, o.TotalAmount,
                       o.PaymentMethod, o.OrderStatus, ISNULL(c.Company,'—') AS Rider
                FROM Orders o
                JOIN Users u ON u.UserID = o.CustomerID
                LEFT JOIN Users c ON c.UserID = o.DeliveryID
                ORDER BY o.OrderDate DESC");

            gvUsers.DataSource = Db.Query(
                "SELECT UserID, FullName, Username, Role, Phone, Status FROM Users ORDER BY Role, FullName");

            lblRevenue.Text = Convert.ToDecimal(Db.Scalar(
                "SELECT ISNULL(SUM(TotalAmount),0) FROM Orders " +
                "WHERE CAST(OrderDate AS DATE)=CAST(GETDATE() AS DATE) " +
                "AND OrderStatus NOT IN ('Cancelled','Rejected')")).ToString("C");
            lblLow.Text = Convert.ToInt32(Db.Scalar(
                "SELECT COUNT(*) FROM Products WHERE Active=1 AND StockQuantity<=Threshold")).ToString();
            lblPending.Text = Convert.ToInt32(Db.Scalar(
                "SELECT COUNT(*) FROM Orders WHERE OrderStatus='Pending'")).ToString();
            lblPartners.Text = Convert.ToInt32(Db.Scalar(
                "SELECT COUNT(*) FROM Users WHERE Role='delivery' AND Status='active' AND Available=1")).ToString();
        }
    }

    /// <summary>Add / edit dialog for a product record.</summary>
    public class ProductDialog : Form
    {
        private readonly int _id;
        private readonly TextBox name = new TextBox();
        private readonly ComboBox category = new ComboBox();
        private readonly NumericUpDown price = new NumericUpDown();
        private readonly NumericUpDown stock = new NumericUpDown();
        private readonly NumericUpDown threshold = new NumericUpDown();
        private readonly DateTimePicker expiry = new DateTimePicker();

        public ProductDialog(int productId)
        {
            _id = productId;
            Text = productId == 0 ? "Add product" : "Edit product #" + productId;
            Size = new System.Drawing.Size(420, 360);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            StartPosition = FormStartPosition.CenterParent;

            category.Items.AddRange(new object[] { "Groceries", "Dairy", "Snacks", "Beverages" });
            category.SelectedIndex = 0;
            price.Maximum = 10000; price.DecimalPlaces = 2; price.Increment = 0.25m;
            stock.Maximum = 99999; threshold.Maximum = 9999; threshold.Value = 10;

            var rows = new (string label, Control c)[]
            {
                ("Product name", name), ("Category", category), ("Unit price", price),
                ("Stock quantity", stock), ("Low-stock threshold", threshold), ("Expiry date", expiry)
            };
            for (int i = 0; i < rows.Length; i++)
            {
                var l = new Label { Text = rows[i].label, Location = new System.Drawing.Point(20, 20 + i * 45), AutoSize = true };
                rows[i].c.Location = new System.Drawing.Point(170, 16 + i * 45);
                rows[i].c.Width = 200;
                Controls.Add(l);
                Controls.Add(rows[i].c);
            }

            var save = new Button { Text = "SAVE", Location = new System.Drawing.Point(200, 295), Width = 100 };
            save.Click += (s, e) => Save();
            Controls.Add(save);

            if (productId > 0)
            {
                DataTable dt = Db.Query(
                    "SELECT ProductName, Category, Price, StockQuantity, ExpiryDate, Threshold FROM Products WHERE ProductID=@id",
                    ("@id", productId));
                if (dt.Rows.Count == 1)
                {
                    name.Text = (string)dt.Rows[0]["ProductName"];
                    category.SelectedItem = (string)dt.Rows[0]["Category"];
                    price.Value = (decimal)dt.Rows[0]["Price"];
                    stock.Value = (int)dt.Rows[0]["StockQuantity"];
                    threshold.Value = (int)dt.Rows[0]["Threshold"];
                    if (dt.Rows[0]["ExpiryDate"] != DBNull.Value)
                        expiry.Value = (DateTime)dt.Rows[0]["ExpiryDate"];
                }
            }
        }

        private void Save()
        {
            if (string.IsNullOrWhiteSpace(name.Text))
            {
                MessageBox.Show("Product name is required.");
                return;
            }
            if (_id == 0)
            {
                Db.Execute(@"INSERT INTO Products(ProductName, Category, Price, StockQuantity, ExpiryDate, Threshold, Active)
                             VALUES(@n,@c,@p,@s,@e,@t,1)",
                    ("@n", name.Text.Trim()), ("@c", category.SelectedItem),
                    ("@p", price.Value), ("@s", (int)stock.Value),
                    ("@e", expiry.Value.Date), ("@t", (int)threshold.Value));
            }
            else
            {
                Db.Execute(@"UPDATE Products SET ProductName=@n, Category=@c, Price=@p,
                             StockQuantity=@s, ExpiryDate=@e, Threshold=@t WHERE ProductID=@id",
                    ("@n", name.Text.Trim()), ("@c", category.SelectedItem),
                    ("@p", price.Value), ("@s", (int)stock.Value),
                    ("@e", expiry.Value.Date), ("@t", (int)threshold.Value), ("@id", _id));
            }
            DialogResult = DialogResult.OK;
            Close();
        }
    }
}
`,
  },
  {
    path: "Forms/CustomerDashboard.cs",
    lang: "csharp",
    note: "Customer workspace: catalogue, cart, checkout, tracker, cancellations, profile.",
    code: `using System;
using System.Collections.Generic;
using System.Data;
using System.Drawing;
using System.Windows.Forms;
using MiniMarket.Data;

namespace MiniMarket.Forms
{
    public class CustomerDashboard : Form
    {
        private readonly int _userId;
        private readonly FlowLayoutPanel shelf = new FlowLayoutPanel();
        private readonly DataGridView gvOrders = new DataGridView();
        private readonly TextBox search = new TextBox();
        private readonly ComboBox category = new ComboBox();
        private readonly Label lblCart = new Label();
        private readonly Label lblSpend = new Label();
        private readonly DataGridView gvCart = new DataGridView();

        private readonly Dictionary<int, (string name, decimal price, int qty, int stock)> _cart = new();

        public CustomerDashboard(int userId, string fullName)
        {
            _userId = userId;
            Text = "Mini Market — Customer / " + fullName;
            Size = new Size(1280, 800);
            StartPosition = FormStartPosition.CenterScreen;

            var top = new Panel { Dock = DockStyle.Top, Height = 54 };
            search.Location = new Point(14, 16); search.Width = 240;
            search.PlaceholderText = "Search products…";
            search.TextChanged += (s, e) => LoadShelf();
            category.Location = new Point(270, 16); category.Width = 160;
            category.DropDownStyle = ComboBoxStyle.DropDownList;
            category.Items.AddRange(new object[] { "All", "Groceries", "Dairy", "Snacks", "Beverages" });
            category.SelectedIndex = 0;
            category.SelectedIndexChanged += (s, e) => LoadShelf();

            var btnCheckout = new Button { Text = "CHECKOUT", Location = new Point(900, 12), Width = 130, Height = 32 };
            btnCheckout.Click += (s, e) => Checkout();
            var btnOrders = new Button { Text = "MY ORDERS", Location = new Point(1040, 12), Width = 120, Height = 32 };
            btnOrders.Click += (s, e) => ShowOrders();
            var btnProfile = new Button { Text = "PROFILE", Location = new Point(1170, 12), Width = 90, Height = 32 };
            btnProfile.Click += (s, e) => EditProfile();

            lblCart.Text = "Basket: 0 items · $0.00";
            lblCart.Location = new Point(450, 18); lblCart.AutoSize = true;
            lblCart.Font = new Font("Consolas", 10F, FontStyle.Bold);

            top.Controls.AddRange(new Control[] { search, category, lblCart, btnCheckout, btnOrders, btnProfile });

            shelf.Dock = DockStyle.Fill;
            shelf.AutoScroll = true;
            shelf.Padding = new Padding(12);

            lblSpend.Text = "Loading…";
            lblSpend.Dock = DockStyle.Bottom; lblSpend.Height = 34;
            lblSpend.TextAlign = ContentAlignment.MiddleLeft;
            lblSpend.Padding = new Padding(14, 0, 0, 0);

            Controls.AddRange(new Control[] { shelf, lblSpend, top });
            LoadShelf();
            RefreshSpend();
        }

        // ------------------------------------------------------------ CATALOGUE
        private void LoadShelf()
        {
            shelf.Controls.Clear();
            string sql = @"SELECT ProductID, ProductName, Category, Price, StockQuantity, ExpiryDate
                           FROM Products
                           WHERE Active=1 AND StockQuantity > 0
                             AND (@c = 'All' OR Category = @c)
                             AND ProductName LIKE @q
                           ORDER BY Category, ProductName";
            DataTable dt = Db.Query(sql,
                ("@c", category.SelectedItem?.ToString() ?? "All"),
                ("@q", "%" + search.Text.Trim() + "%"));

            foreach (DataRow r in dt.Rows)
                shelf.Controls.Add(ProductCard(r));

            if (dt.Rows.Count == 0)
                shelf.Controls.Add(new Label { Text = "Nothing on this shelf.", Padding = new Padding(20) });
        }

        private Control ProductCard(DataRow r)
        {
            int id = (int)r["ProductID"];
            var card = new Panel { Width = 240, Height = 168, Margin = new Padding(10), BackColor = Color.White };
            card.BorderStyle = BorderStyle.FixedSingle;

            var title = new Label
            {
                Text = (string)r["ProductName"],
                Location = new Point(12, 10), Width = 216, Height = 34,
                Font = new Font("Arial", 10F, FontStyle.Bold)
            };
            var meta = new Label
            {
                Text = r["Category"] + "  ·  exp " + Convert.ToDateTime(r["ExpiryDate"]).ToString("dd/MM/yy"),
                Location = new Point(12, 48), AutoSize = true,
                ForeColor = Color.FromArgb(138, 130, 114),
                Font = new Font("Consolas", 8F)
            };
            var priceLbl = new Label
            {
                Text = ((decimal)r["Price"]).ToString("C"),
                Location = new Point(12, 72), AutoSize = true,
                ForeColor = Color.FromArgb(224, 69, 28),
                Font = new Font("Arial Black", 14F)
            };
            var stockLbl = new Label
            {
                Text = r["StockQuantity"] + " in stock",
                Location = new Point(12, 106), AutoSize = true,
                ForeColor = Color.FromArgb(31, 107, 74),
                Font = new Font("Consolas", 8F)
            };
            var add = new Button
            {
                Text = "ADD TO CART",
                Location = new Point(12, 130), Width = 214, Height = 30,
                BackColor = Color.FromArgb(23, 21, 15), ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            add.Click += (s, e) => AddToCart(id, (string)r["ProductName"], (decimal)r["Price"], (int)r["StockQuantity"]);

            card.Controls.AddRange(new Control[] { title, meta, priceLbl, stockLbl, add });
            return card;
        }

        // ------------------------------------------------------------ CART
        private void AddToCart(int id, string name, decimal price, int stock)
        {
            int current = _cart.ContainsKey(id) ? _cart[id].qty : 0;
            if (current + 1 > stock)
            {
                MessageBox.Show("Only " + stock + " unit(s) available.", "Stock limit");
                return;
            }
            _cart[id] = (name, price, current + 1, stock);
            RenderCart();
        }

        private void RenderCart()
        {
            int items = 0; decimal total = 0;
            foreach (var l in _cart.Values) { items += l.qty; total += l.qty * l.price; }
            lblCart.Text = "Basket: " + items + " item(s) · " + total.ToString("C");
        }

        // ------------------------------------------------------------ CHECKOUT
        private void Checkout()
        {
            if (_cart.Count == 0) { MessageBox.Show("Your basket is empty."); return; }

            using var dlg = new Form { Text = "Checkout", Size = new Size(460, 340), FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterParent };
            var addr = new TextBox { Location = new Point(20, 30), Width = 400, Text = LoadAddress() };
            var phone = new TextBox { Location = new Point(20, 75), Width = 400 };
            var pay = new ComboBox { Location = new Point(20, 120), Width = 260, DropDownStyle = ComboBoxStyle.DropDownList };
            pay.Items.AddRange(new object[] { "Cash on Delivery", "Digital Payment" });
            pay.SelectedIndex = 0;
            var lblA = new Label { Text = "Delivery address", Location = new Point(20, 10), AutoSize = true };
            var lblP = new Label { Text = "Contact number", Location = new Point(20, 56), AutoSize = true };
            var lblM = new Label { Text = "Payment method", Location = new Point(20, 101), AutoSize = true };
            var ok = new Button { Text = "PLACE ORDER", Location = new Point(20, 175), Width = 200, Height = 36 };
            ok.Click += (s, e) =>
            {
                try
                {
                    var lines = new List<(int, int)>();
                    foreach (var kv in _cart) lines.Add((kv.Key, kv.Value.qty));

                    int orderId = Db.PlaceOrder(_userId, addr.Text, phone.Text,
                        pay.SelectedItem.ToString(), lines, out decimal total);

                    _cart.Clear();
                    RenderCart();
                    MessageBox.Show(
                        "Order #" + orderId + Environment.NewLine +
                        "Total: " + total.ToString("C") + Environment.NewLine +
                        "Payment: " + pay.SelectedItem + Environment.NewLine + Environment.NewLine +
                        "Status: Pending — the shop owner will confirm shortly.",
                        "Invoice / Receipt", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    dlg.Close();
                    RefreshSpend();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(ex.Message, "Checkout failed", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
            };
            dlg.Controls.AddRange(new Control[] { lblA, addr, lblP, phone, lblM, pay, ok });
            dlg.ShowDialog(this);
        }

        private string LoadAddress() =>
            (string)Db.Scalar("SELECT Address FROM Users WHERE UserID=@id", ("@id", _userId)) ?? "";

        // ------------------------------------------------------------ ORDERS
        private void ShowOrders()
        {
            var dlg = new Form { Text = "My orders", Size = new Size(900, 520), StartPosition = FormStartPosition.CenterParent };
            gvOrders.Dock = DockStyle.Fill;
            gvOrders.ReadOnly = true;
            gvOrders.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
            RefreshOrders();

            var cancel = new Button { Text = "CANCEL SELECTED (pending only)", Dock = DockStyle.Bottom, Height = 38 };
            cancel.Click += (s, e) =>
            {
                if (gvOrders.CurrentRow == null) return;
                int id = Convert.ToInt32(gvOrders.CurrentRow.Cells["OrderID"].Value);
                string status = gvOrders.CurrentRow.Cells["OrderStatus"].Value.ToString();
                if (status != "Pending")
                {
                    MessageBox.Show("Only orders still Pending can be cancelled.");
                    return;
                }
                Db.Execute("UPDATE Orders SET OrderStatus='Cancelled' WHERE OrderID=@id", ("@id", id));
                Db.ReturnStock(id);
                RefreshOrders();
                RefreshSpend();
            };

            dlg.Controls.Add(gvOrders);
            dlg.Controls.Add(cancel);
            dlg.ShowDialog(this);
        }

        private void RefreshOrders()
        {
            gvOrders.DataSource = Db.Query(@"
                SELECT o.OrderID, o.OrderDate, o.TotalAmount, o.PaymentMethod, o.OrderStatus,
                       ISNULL(c.Company,'—') AS Rider, o.DeliveryAddress
                FROM Orders o
                LEFT JOIN Users c ON c.UserID = o.DeliveryID
                WHERE o.CustomerID = @c
                ORDER BY o.OrderDate DESC", ("@c", _userId));
        }

        private void RefreshSpend()
        {
            decimal spent = Convert.ToDecimal(Db.Scalar(@"
                SELECT ISNULL(SUM(TotalAmount),0) FROM Orders
                WHERE CustomerID=@c AND OrderStatus NOT IN ('Cancelled','Rejected')", ("@c", _userId)));
            int total = Convert.ToInt32(Db.Scalar(
                "SELECT COUNT(*) FROM Orders WHERE CustomerID=@c", ("@c", _userId)));
            lblSpend.Text = "Orders placed: " + total + "     Lifetime spend: " + spent.ToString("C");
        }

        // ------------------------------------------------------------ PROFILE
        private void EditProfile()
        {
            DataTable dt = Db.Query(
                "SELECT FullName, Phone, Address, Email FROM Users WHERE UserID=@id", ("@id", _userId));
            using var dlg = new Form { Text = "Profile", Size = new Size(460, 320), FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterParent };

            var phone = new TextBox { Location = new Point(20, 40), Width = 390, Text = dt.Rows[0]["Phone"]?.ToString() };
            var addr = new TextBox { Location = new Point(20, 90), Width = 390, Text = dt.Rows[0]["Address"]?.ToString() };
            var mail = new TextBox { Location = new Point(20, 140), Width = 390, Text = dt.Rows[0]["Email"]?.ToString() };
            var pass = new TextBox { Location = new Point(20, 190), Width = 390, UseSystemPasswordChar = true };
            var save = new Button { Text = "SAVE", Location = new Point(20, 230), Width = 120 };
            save.Click += (s, e) =>
            {
                string sql = @"UPDATE Users SET Phone=@p, Address=@a, Email=@m
                               " + (pass.Text.Length >= 6 ? ", Password=@pw " : "") +
                              "WHERE UserID=@id";
                var args = new List<(string, object)>
                {
                    ("@p", phone.Text), ("@a", addr.Text), ("@m", mail.Text), ("@id", _userId)
                };
                if (pass.Text.Length >= 6) args.Add(("@pw", Db.Sha256(pass.Text)));
                Db.Execute(sql, args.ToArray());
                MessageBox.Show("Profile updated.");
                dlg.Close();
            };
            dlg.Controls.AddRange(new Control[] { phone, addr, mail, pass, save });
            dlg.ShowDialog(this);
        }
    }
}
`,
  },
  {
    path: "Forms/DeliveryDashboard.cs",
    lang: "csharp",
    note: "Delivery company workspace: queue, pickup/drop status, COD ledger, availability, history.",
    code: `using System;
using System.Data;
using System.Drawing;
using System.Windows.Forms;
using MiniMarket.Data;

namespace MiniMarket.Forms
{
    public class DeliveryDashboard : Form
    {
        private readonly int _userId;
        private readonly DataGridView gvQueue = new DataGridView();
        private readonly DataGridView gvHistory = new DataGridView();
        private readonly Label lblPending = new Label();
        private readonly Label lblDone = new Label();
        private readonly Label lblEarnings = new Label();
        private readonly Label lblCod = new Label();
        private readonly CheckBox chkAvailable = new CheckBox();

        public DeliveryDashboard(int userId, string fullName)
        {
            _userId = userId;
            Text = "Mini Market — Delivery Company / " + fullName;
            Size = new Size(1240, 780);
            StartPosition = FormStartPosition.CenterScreen;

            var kpi = new Panel { Dock = DockStyle.Top, Height = 96, BackColor = Color.FromArgb(23, 21, 15) };
            kpi.Controls.Add(Make("ASSIGNED / PENDING PICKUP", lblPending, 20));
            kpi.Controls.Add(Make("COMPLETED DELIVERIES", lblDone, 300));
            kpi.Controls.Add(Make("COD COLLECTED", lblCod, 580));
            kpi.Controls.Add(Make("EARNINGS / COMMISSION", lblEarnings, 860));

            var bar = new Panel { Dock = DockStyle.Top, Height = 46 };
            chkAvailable.Text = "AVAILABLE FOR NEW ORDERS";
            chkAvailable.Location = new Point(16, 14);
            chkAvailable.AutoSize = true;
            chkAvailable.Checked = true;
            chkAvailable.CheckedChanged += (s, e) =>
                Db.Execute("UPDATE Users SET Available=@a WHERE UserID=@id",
                    ("@a", chkAvailable.Checked), ("@id", _userId));

            Button Act(string text, int x, EventHandler onClick)
            {
                var b = new Button { Text = text, Location = new Point(x, 8), Width = 130, Height = 30 };
                b.Click += onClick;
                bar.Controls.Add(b);
                return b;
            }

            Act("PICKED UP", 260, (s, e) => Advance("Picked Up"));
            Act("OUT FOR DELIVERY", 400, (s, e) => Advance("Out for Delivery"));
            Act("DELIVERED", 545, (s, e) => Advance("Delivered"));
            Act("DELIVERY FAILED", 685, (s, e) => MarkFailed());
            Act("SETTLE COD", 830, (s, e) => SettleCod());
            bar.Controls.Add(chkAvailable);

            var tabs = new TabControl { Dock = DockStyle.Fill };
            var pageQueue = new TabPage("Active queue");
            gvQueue.Dock = DockStyle.Fill;
            gvQueue.ReadOnly = true;
            gvQueue.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
            gvQueue.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill;
            pageQueue.Controls.Add(gvQueue);

            var pageHistory = new TabPage("Delivery history");
            gvHistory.Dock = DockStyle.Fill;
            gvHistory.ReadOnly = true;
            gvHistory.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill;
            pageHistory.Controls.Add(gvHistory);

            tabs.TabPages.Add(pageQueue);
            tabs.TabPages.Add(pageHistory);

            Controls.AddRange(new Control[] { tabs, bar, kpi });
            RefreshAll();
        }

        private Label Make(string caption, Label value, int x)
        {
            var c = new Label
            {
                Text = caption, AutoSize = true, Location = new Point(x, 20),
                ForeColor = Color.FromArgb(138, 130, 114), Font = new Font("Consolas", 8F)
            };
            value.Font = new Font("Arial Black", 20F);
            value.ForeColor = Color.FromArgb(244, 239, 228);
            value.AutoSize = true;
            value.Location = new Point(x, 46);
            var p = new Panel();
            p.Controls.Add(c); p.Controls.Add(value);
            return p;
        }

        private int SelectedOrder()
        {
            if (gvQueue.CurrentRow == null) { MessageBox.Show("Select an order first."); return -1; }
            return Convert.ToInt32(gvQueue.CurrentRow.Cells["OrderID"].Value);
        }

        private void Advance(string status)
        {
            int id = SelectedOrder();
            if (id < 0) return;
            string extra = status == "Delivered" ? ", DeliveredAt=GETDATE()" :
                           status == "Picked Up" ? ", PickedUpAt=GETDATE()" : "";
            Db.Execute("UPDATE Orders SET OrderStatus=@s" + extra + " WHERE OrderID=@id",
                ("@s", status), ("@id", id));
            if (status == "Delivered")
                Db.Execute("UPDATE Payments SET PaymentStatus='Paid' WHERE OrderID=@id", ("@id", id));
            RefreshAll();
        }

        private void MarkFailed()
        {
            int id = SelectedOrder();
            if (id < 0) return;
            string[] reasons =
                { "Recipient unavailable", "Wrong address", "Customer refused delivery", "Damaged in transit", "Phone unreachable" };
            using var pick = new Form { Text = "Failure reason", Size = new Size(380, 180), FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterParent };
            var combo = new ComboBox { Location = new Point(20, 20), Width = 300, DropDownStyle = ComboBoxStyle.DropDownList };
            combo.Items.AddRange(reasons);
            combo.SelectedIndex = 0;
            var ok = new Button { Text = "REPORT", Location = new Point(20, 70), Width = 120 };
            ok.Click += (s, e) =>
            {
                Db.Execute("UPDATE Orders SET OrderStatus='Delivery Failed', FailReason=@r WHERE OrderID=@id",
                    ("@r", combo.SelectedItem.ToString()), ("@id", id));
                pick.Close();
                RefreshAll();
            };
            pick.Controls.AddRange(new Control[] { combo, ok });
            pick.ShowDialog(this);
        }

        private void SettleCod()
        {
            if (gvQueue.CurrentRow == null) return;
            int id = Convert.ToInt32(gvQueue.CurrentRow.Cells["OrderID"].Value);
            Db.Execute("UPDATE Orders SET CodSettled=1 WHERE OrderID=@id", ("@id", id));
            RefreshAll();
        }

        private void RefreshAll()
        {
            gvQueue.DataSource = Db.Query(@"
                SELECT o.OrderID, u.FullName AS Customer, o.DeliveryAddress AS Address, u.Phone,
                       o.TotalAmount, o.PaymentMethod, o.OrderStatus, o.OrderDate
                FROM Orders o JOIN Users u ON u.UserID = o.CustomerID
                WHERE o.DeliveryID = @me
                  AND o.OrderStatus IN ('Confirmed','Picked Up','Out for Delivery')
                ORDER BY o.OrderDate", ("@me", _userId));

            gvHistory.DataSource = Db.Query(@"
                SELECT o.OrderID, u.FullName AS Customer, o.PickedUpAt, o.DeliveredAt,
                       o.TotalAmount, o.PaymentMethod, o.CodSettled
                FROM Orders o JOIN Users u ON u.UserID = o.CustomerID
                WHERE o.DeliveryID = @me AND o.OrderStatus = 'Delivered'
                ORDER BY o.DeliveredAt DESC", ("@me", _userId));

            lblPending.Text = Convert.ToInt32(Db.Scalar(
                "SELECT COUNT(*) FROM Orders WHERE DeliveryID=@me AND OrderStatus IN ('Confirmed','Picked Up','Out for Delivery')",
                ("@me", _userId))).ToString();

            lblDone.Text = Convert.ToInt32(Db.Scalar(
                "SELECT COUNT(*) FROM Orders WHERE DeliveryID=@me AND OrderStatus='Delivered'",
                ("@me", _userId))).ToString();

            lblCod.Text = Convert.ToDecimal(Db.Scalar(@"
                SELECT ISNULL(SUM(TotalAmount),0) FROM Orders
                WHERE DeliveryID=@me AND PaymentMethod='Cash on Delivery'
                  AND OrderStatus='Delivered' AND CodSettled=0", ("@me", _userId))).ToString("C");

            decimal fees = Convert.ToDecimal(Db.Scalar(@"
                SELECT ISNULL(SUM(DeliveryFee),0) FROM Orders
                WHERE DeliveryID=@me AND OrderStatus='Delivered'", ("@me", _userId)));
            lblEarnings.Text = fees.ToString("C") + "  (60% = " + (fees * 0.6m).ToString("C") + ")";

            chkAvailable.Checked = (bool)Db.Scalar(
                "SELECT Available FROM Users WHERE UserID=@id", ("@id", _userId));
        }
    }
}
`,
  },
  {
    path: "Database/MiniMarket.sql",
    lang: "sql",
    note: "SQL Server script: five tables, constraints, indexes, demo rows.",
    code: `/* ============================================================
   Mini Market Management System — SQL Server schema + seed
   Tables: Users, Products, Orders, OrderDetails, Payments
   ============================================================ */
IF DB_ID('MiniMarketDB') IS NULL CREATE DATABASE MiniMarketDB;
GO
USE MiniMarketDB;
GO

IF OBJECT_ID('OrderDetails') IS NOT NULL DROP TABLE OrderDetails;
IF OBJECT_ID('Payments')     IS NOT NULL DROP TABLE Payments;
IF OBJECT_ID('Orders')       IS NOT NULL DROP TABLE Orders;
IF OBJECT_ID('Products')     IS NOT NULL DROP TABLE Products;
IF OBJECT_ID('Users')        IS NOT NULL DROP TABLE Users;
GO

CREATE TABLE Users (
    UserID    INT IDENTITY(1,1) PRIMARY KEY,
    FullName  NVARCHAR(120)  NOT NULL,
    Username  NVARCHAR(120)  NOT NULL UNIQUE,
    Email     NVARCHAR(160)  NULL,
    Password  NVARCHAR(128)  NOT NULL,           -- SHA-256 hex
    Role      NVARCHAR(20)   NOT NULL
              CHECK (Role IN ('customer','owner','delivery')),
    Phone     NVARCHAR(32)   NULL,
    Address   NVARCHAR(300)  NULL,
    Company   NVARCHAR(120)  NULL,               -- delivery companies only
    Status    NVARCHAR(20)   NOT NULL DEFAULT 'active',
    Available BIT            NOT NULL DEFAULT 1, -- rider availability toggle
    JoinedAt  DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE Products (
    ProductID     INT IDENTITY(1,1) PRIMARY KEY,
    ProductName   NVARCHAR(160) NOT NULL,
    Category      NVARCHAR(40)  NOT NULL
                  CHECK (Category IN ('Groceries','Dairy','Snacks','Beverages')),
    Price         DECIMAL(10,2) NOT NULL,
    StockQuantity INT           NOT NULL DEFAULT 0,
    ExpiryDate    DATE          NULL,
    ImagePath     NVARCHAR(260) NULL,
    Unit          NVARCHAR(40)  NULL,
    Threshold     INT           NOT NULL DEFAULT 10,  -- low-stock alert level
    Active        BIT           NOT NULL DEFAULT 1
);

CREATE TABLE Orders (
    OrderID         INT IDENTITY(1,1) PRIMARY KEY,
    CustomerID      INT NOT NULL REFERENCES Users(UserID),
    DeliveryID      INT NULL REFERENCES Users(UserID),   -- nullable until assigned
    OrderDate       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    TotalAmount     DECIMAL(10,2) NOT NULL DEFAULT 0,
    DeliveryFee     DECIMAL(10,2) NOT NULL DEFAULT 2.50,
    PaymentMethod   NVARCHAR(30) NOT NULL DEFAULT 'Cash on Delivery',
    OrderStatus     NVARCHAR(30) NOT NULL DEFAULT 'Pending'
                    CHECK (OrderStatus IN ('Pending','Confirmed','Picked Up',
                          'Out for Delivery','Delivered','Rejected','Cancelled','Delivery Failed')),
    DeliveryAddress NVARCHAR(300) NULL,
    Phone           NVARCHAR(32)  NULL,
    FailReason      NVARCHAR(200) NULL,
    PickedUpAt      DATETIME2 NULL,
    DeliveredAt     DATETIME2 NULL,
    CodSettled      BIT NOT NULL DEFAULT 0
);
CREATE INDEX IX_Orders_Status   ON Orders(OrderStatus);
CREATE INDEX IX_Orders_Customer ON Orders(CustomerID);

CREATE TABLE OrderDetails (
    DetailID  INT IDENTITY(1,1) PRIMARY KEY,
    OrderID   INT NOT NULL REFERENCES Orders(OrderID) ON DELETE CASCADE,
    ProductID INT NOT NULL REFERENCES Products(ProductID),
    Quantity  INT NOT NULL CHECK (Quantity > 0),
    UnitPrice DECIMAL(10,2) NOT NULL,
    SubTotal  DECIMAL(10,2) NOT NULL
);
CREATE INDEX IX_Details_Order ON OrderDetails(OrderID);

CREATE TABLE Payments (
    PaymentID       INT IDENTITY(1,1) PRIMARY KEY,
    OrderID         INT NOT NULL REFERENCES Orders(OrderID),
    AmountPaid      DECIMAL(10,2) NOT NULL,
    PaymentStatus   NVARCHAR(30) NOT NULL DEFAULT 'Paid',
    Method          NVARCHAR(30) NOT NULL DEFAULT 'Cash on Delivery',
    TransactionDate DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

/* ------------------------------- seed ------------------------------- */
-- demo passwords are stored as SHA-256 of 'mmms::' + password
-- Passwords are SHA-256 over the prefixed plaintext:  SHA2_256('mmms::' + password)
-- owner123 for the owner, demo1234 for everyone else (same values as Db.Sha256()).
DECLARE @ownerHash NVARCHAR(64) =
    CONVERT(NVARCHAR(64), HASHBYTES('SHA2_256', CONCAT(N'mmms::', N'owner123')), 2);
DECLARE @demoHash  NVARCHAR(64) =
    CONVERT(NVARCHAR(64), HASHBYTES('SHA2_256', CONCAT(N'mmms::', N'demo1234')), 2);

INSERT INTO Users (FullName, Username, Email, Password, Role, Phone, Address, Company) VALUES
 (N'Rehana Kapoor','owner','owner@minimarket.app',@ownerHash,'owner',
  '+1 415 900 1000',N'42 Brookfield High Street',NULL),
 (N'Amelia Hart','amelia','amelia@shopmail.com',@demoHash,'customer','+1 415 220 8871',N'218 Larkspur Lane, Brookfield',NULL),
 (N'Daniel Okafor','daniel','daniel@shopmail.com',@demoHash,'customer','+1 415 771 4402',N'12 Hartley Court, Northgate',NULL),
 (N'Priya Raman','priya','priya@shopmail.com',@demoHash,'customer','+1 628 904 1176',N'940 Cedar Street, Eastbrook',NULL),
 (N'SwiftCart Logistics','swiftcart','swift@courier.co',@demoHash,'delivery','+1 415 118 9004',N'Depot 7, Industrial Way',N'SwiftCart Logistics'),
 (N'MetroRider Express','metrorider','metro@courier.co',@demoHash,'delivery','+1 628 442 1187',N'Depot 9, Industrial Way',N'MetroRider Express'),
 (N'Nadia Rides','nadiarides','nadia@courier.co',@demoHash,'delivery','+1 628 331 7745',N'19 Foundry Row, Northgate',N'Nadia Rides');
UPDATE Users SET Status='pending' WHERE Username='nadiarides';
GO

INSERT INTO Products (ProductName, Category, Price, StockQuantity, ExpiryDate, Unit, Threshold) VALUES
 (N'Basmati Rice 5kg','Groceries',12.40,48,DATEADD(DAY,240,GETDATE()),'bag',10),
 (N'Extra Virgin Olive Oil 1L','Groceries',9.80,12,DATEADD(DAY,300,GETDATE()),'bottle',8),
 (N'Penne Pasta 500g','Groceries',2.25,4,DATEADD(DAY,400,GETDATE()),'pack',10),
 (N'Fresh Milk 1L','Dairy',1.65,22,DATEADD(DAY,6,GETDATE()),'bottle',12),
 (N'Salted Butter 250g','Dairy',4.20,3,DATEADD(DAY,45,GETDATE()),'block',8),
 (N'Free-Range Eggs 12pc','Dairy',4.55,27,DATEADD(DAY,18,GETDATE()),'tray',10),
 (N'Potato Chips 150g','Snacks',2.80,40,DATEADD(DAY,150,GETDATE()),'bag',12),
 (N'Dark Chocolate 90g','Snacks',3.15,18,DATEADD(DAY,220,GETDATE()),'bar',10),
 (N'Cola 1.5L','Beverages',2.35,35,DATEADD(DAY,190,GETDATE()),'bottle',12),
 (N'Orange Juice 1L','Beverages',3.90,11,DATEADD(DAY,25,GETDATE()),'carton',10),
 (N'Ground Coffee 250g','Beverages',8.60,6,DATEADD(DAY,270,GETDATE()),'pack',8);
GO

/* Convenience view used by the Shop Owner dashboard */
CREATE VIEW vw_DailySales AS
SELECT CAST(OrderDate AS DATE) AS SaleDate,
       COUNT(*)                AS Orders,
       SUM(TotalAmount)        AS Revenue
FROM   Orders
WHERE  OrderStatus NOT IN ('Cancelled','Rejected','Delivery Failed')
GROUP  BY CAST(OrderDate AS DATE);
GO

/* Pending orders awaiting owner approval */
CREATE VIEW vw_PendingOrders AS
SELECT o.OrderID, u.FullName AS Customer, o.OrderDate, o.TotalAmount, o.PaymentMethod
FROM   Orders o JOIN Users u ON u.UserID = o.CustomerID
WHERE  o.OrderStatus = 'Pending';
GO
`,
  },
  {
    path: "App.config",
    lang: "xml",
    note: "Runtime configuration — the only file you normally edit to point at your server.",
    code: `<?xml version="1.0" encoding="utf-8" ?>
<configuration>
  <connectionStrings>
    <!-- LocalDB ships with Visual Studio; SQLEXPRESS is the full Express install. -->
    <add name="MiniMarket"
         connectionString="Server=.\\\\SQLEXPRESS;Database=MiniMarketDB;Trusted_Connection=True;TrustServerCertificate=True;"
         providerName="System.Data.SqlClient" />
  </connectionStrings>
  <appSettings>
    <add key="DeliveryFee" value="2.50" />
    <add key="LowStockThreshold" value="10" />
    <add key="CommissionRate" value="0.60" />
  </appSettings>
</configuration>
`,
  },
  {
    path: "Models/Models.cs",
    lang: "csharp",
    note: "Plain objects for the five tables, used by the UI layer instead of raw DataRows.",
    code: `using System;

namespace MiniMarket.Models
{
    public class User
    {
        public int UserID { get; set; }
        public string FullName { get; set; } = "";
        public string Username { get; set; } = "";
        public string Email { get; set; } = "";
        public string Role { get; set; } = "customer";   // customer | owner | delivery
        public string Phone { get; set; } = "";
        public string Address { get; set; } = "";
        public string Company { get; set; } = "";
        public string Status { get; set; } = "active";   // active | pending | suspended
        public bool Available { get; set; } = true;
    }

    public class Product
    {
        public int ProductID { get; set; }
        public string ProductName { get; set; } = "";
        public string Category { get; set; } = "Groceries";
        public decimal Price { get; set; }
        public int StockQuantity { get; set; }
        public DateTime? ExpiryDate { get; set; }
        public string ImagePath { get; set; } = "";
        public int Threshold { get; set; } = 10;
        public bool Active { get; set; } = true;

        public bool IsLow => Active && StockQuantity <= Threshold;
        public bool IsExpired => ExpiryDate.HasValue && ExpiryDate.Value.Date < DateTime.Today;
    }

    public class Order
    {
        public int OrderID { get; set; }
        public int CustomerID { get; set; }
        public int? DeliveryID { get; set; }
        public DateTime OrderDate { get; set; } = DateTime.Now;
        public decimal TotalAmount { get; set; }
        public decimal DeliveryFee { get; set; } = 2.50m;
        public string PaymentMethod { get; set; } = "Cash on Delivery";
        public string OrderStatus { get; set; } = "Pending";
        public string DeliveryAddress { get; set; } = "";
        public string Phone { get; set; } = "";
        public string FailReason { get; set; } = "";
        public bool CodSettled { get; set; }

        public bool CanCancel => OrderStatus == "Pending";
        public bool IsOpen => OrderStatus is "Pending" or "Confirmed" or "Picked Up" or "Out for Delivery";
    }

    public class OrderDetail
    {
        public int DetailID { get; set; }
        public int OrderID { get; set; }
        public int ProductID { get; set; }
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public decimal SubTotal { get; set; }
    }

    public class Payment
    {
        public int PaymentID { get; set; }
        public int OrderID { get; set; }
        public decimal AmountPaid { get; set; }
        public string PaymentStatus { get; set; } = "Paid";
        public DateTime TransactionDate { get; set; } = DateTime.Now;
    }
}
`,
  },
  {
    path: ".vscode/launch.json",
    lang: "json",
    note: "VS Code debug configuration for the Windows Forms executable.",
    code: `{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug MiniMarket (Windows)",
      "type": "coreclr",
      "request": "launch",
      "preLaunchTask": "build",
      "program": "\${workspaceFolder}/bin/Debug/net8.0-windows/MiniMarket.dll",
      "cwd": "\${workspaceFolder}",
      "console": "internalConsole",
      "stopAtEntry": false
    }
  ]
}
`,
  },
  {
    path: ".vscode/tasks.json",
    lang: "json",
    note: "Build task used by launch.json — 'dotnet build' on the project.",
    code: `{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "build",
      "command": "dotnet",
      "type": "process",
      "args": ["build", "\${workspaceFolder}/MiniMarket.csproj", "/property:GenerateFullPaths=true"],
      "group": { "kind": "build", "isDefault": true },
      "problemMatcher": "$msCompile"
    },
    {
      "label": "run",
      "command": "dotnet",
      "type": "process",
      "args": ["run", "--project", "\${workspaceFolder}/MiniMarket.csproj"],
      "group": "test",
      "problemMatcher": "$msCompile"
    }
  ]
}
`,
  },
  {
    path: ".gitignore",
    lang: "gitignore",
    note: "Keeps build output, user options and secrets out of the repository.",
    code: `# build
bin/
obj/
out/
*.user
*.suo

# visual studio / vscode
.vs/
.vscode/*.local.json

# secrets
appsettings.local.json
*.publish.xml

# os
.DS_Store
Thumbs.db
`,
  },
];

export const RUN_STEPS: { title: string; body: string[] }[] = [
  {
    title: "01 · Install the toolchain",
    body: [
      "Install the .NET 8 SDK (Windows x64 installer) from dotnet.microsoft.com/download.",
      "Install SQL Server 2019 Express or LocalDB, plus SSMS for running scripts.",
      "Install Visual Studio 2022 with the '.NET desktop development' workload — or VS Code with the C# Dev Kit extension.",
      "Verify: open a terminal and run 'dotnet --version'. It must print 8.x.",
    ],
  },
  {
    title: "02 · Create the database",
    body: [
      "Open SSMS and connect to .\\SQLEXPRESS (or your server name).",
      "File → Open → select Database/MiniMarket.sql, then press F5 to execute.",
      "Confirm in Object Explorer that MiniMarketDB exists with Users, Products, Orders, OrderDetails, Payments.",
      "If your server uses SQL authentication, change Data/Db.cs ConnectionString to User Id=...;Password=...;",
    ],
  },
  {
    title: "03 · Run in Visual Studio",
    body: [
      "Open MiniMarket.sln (or File → Open → Folder if you are using the .csproj directly).",
      "Set the startup project to MiniMarket and the framework to net8.0-windows.",
      "Press F5. The unified login portal opens; sign in as owner / owner123 with the role dropdown on Shop Owner.",
    ],
  },
  {
    title: "04 · Run in VS Code",
    body: [
      "Open the repository folder in VS Code and install the recommended C# Dev Kit extension.",
      "Terminal → Run Task → 'build' (this is the task launch.json calls).",
      "Run and Debug panel → choose 'Debug MiniMarket (Windows)' → F5.",
      "Windows Forms requires Windows — on macOS/Linux the build will fail at the net8.0-windows target.",
    ],
  },
  {
    title: "05 · Smoke test the three roles",
    body: [
      "Shop Owner → Products → Add Product, then Orders → Confirm an order that says Pending.",
      "Shop Owner → Dispatch → assign that confirmed order to SwiftCart Logistics.",
      "Sign out, sign in as Customer (amelia / demo1234) → add items → Checkout → watch stock drop in Products.",
      "Sign out, sign in as Delivery Company (swiftcart / demo1234) → Picked Up → Out for Delivery → Delivered.",
      "Repeat as the owner to see revenue, recent sales and the report totals move.",
    ],
  },
];

export const GITHUB_STEPS: { title: string; body: string[] }[] = [
  {
    title: "Repository structure",
    body: [
      "MiniMarketManagement/            ← repo root, the folder you open in VS Code",
      "  MiniMarket.sln                  ← solution, ties the project together",
      "  MiniMarket.csproj               ← project file (net8.0-windows, WinForms, SqlClient)",
      "  Program.cs                      ← entry point",
      "  Data/Db.cs                      ← connection string + ADO.NET helpers + checkout transaction",
      "  Models/Models.cs                ← User, Product, Order, OrderDetail, Payment POCOs",
      "  Forms/LoginForm.cs              ← unified portal + role routing",
      "  Forms/ShopOwnerDashboard.cs     ← admin workspace",
      "  Forms/CustomerDashboard.cs      ← customer workspace",
      "  Forms/DeliveryDashboard.cs      ← delivery workspace",
      "  Database/MiniMarket.sql         ← schema + seed, the single source of truth",
      "  Assets/Products/*.png           ← product images referenced by Products.ImagePath",
      "  .vscode/launch.json             ← debug config so anyone can F5 immediately",
      "  .vscode/tasks.json              ← build task",
      "  .gitignore  README.md  LICENSE",
      "  docs/screenshots/*.png          ← login, owner, customer, delivery screenshots for the readme",
    ],
  },
  {
    title: "Push to GitHub",
    body: [
      "git init",
      "git add .",
      "git commit -m \"feat: mini market management system — RBAC, inventory, orders, delivery\"",
      "git branch -M main",
      "git remote add origin https://github.com/<your-user>/MiniMarketManagement.git",
      "git push -u origin main",
      "Create the repo as Private if it contains a real connection string — otherwise Public.",
    ],
  },
  {
    title: "Keep secrets out of the repo",
    body: [
      "Never commit a real connection string. Put it in App.config (already git-ignored as *.local.json) or read it from an environment variable:",
      "  Environment.GetEnvironmentVariable(\"CONNECTION_STRING\") with a fallback to the dev string.",
      "Rotate the SQL password if it was ever committed, and use git filter-repo to purge history.",
      "The .gitignore in this repository already excludes bin/, obj/, *.user and *.publish.xml.",
    ],
  },
  {
    title: "Ship it live (three options)",
    body: [
      "1. Windows service on the shop PC — publish with 'dotnet publish -c Release -r win-x64 --self-contained true', copy the output to C:\\MiniMarket, and create a Task Scheduler entry that runs MiniMarket.exe at logon. Everyone on the LAN points at that machine.",
      "2. Shared SQL Server on a VPS — install SQL Server on an Azure/AWS Windows VM, open only port 1433 to your shop's IP, and change the connection string in Db.cs to the VM address. The desktop app then works from any till.",
      "3. Full web deployment — this repository's Next.js + PostgreSQL build (npm install && npm run build && npm start behind Nginx/Caddy) is the same system served over HTTP; the schema in src/db/schema.ts mirrors the SQL Server script one-to-one.",
      "Add a GitHub Actions workflow (.github/workflows/build.yml) running 'dotnet build' on windows-latest so every push is verified before you ship.",
    ],
  },
  {
    title: "Recommended git workflow",
    body: [
      "main — always deployable; protect it with a required pull request.",
      "feat/order-status-flow, fix/stock-deduction, docs/readme — short-lived branches off main.",
      "Conventional commits: feat: / fix: / docs: / chore: so the changelog writes itself.",
      "Tag releases: git tag -a v1.0.0 -m \"First working build\" && git push --tags.",
      "Write the report in docs/ with the ER diagram (Users 1—* Orders 1—* OrderDetails *—1 Products, Orders 1—1 Payments).",
    ],
  },
];
