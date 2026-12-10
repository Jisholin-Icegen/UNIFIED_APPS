<%@ Page Language="C#" AutoEventWireup="true" CodeFile="LiveOrders.aspx.cs" Inherits="FoodDashboard_LiveOrders" %>

<html lang="en">
<head>
    <title>Meal Order List | DIAL50</title>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="../favicon.png" />
    <link rel="stylesheet" type="text/css" href="../css/bootstrap.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/sumoselect.min.css" />
    <link rel="stylesheet" href="../fontawesome/css/all.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/style.css" />
    <link rel="stylesheet" type="text/css" href="../css/MealOrderList.css?v=20261205d" />
    <link href="../css/changepwd.css" rel="stylesheet" />

    <script src="../js/jquery-3.6.4.min.js" type="text/javascript"></script>
    <script src="../js/bootstrap.bundle.min.js"></script>
    <script src="../js/jquery.sumoselect.min.js"></script>
    <script src="../js/aes.js" type="text/javascript"></script>
    <script src="../js/MealOrderList.js?v=20261205d" type="text/javascript"></script>
    <script src="../js/bulk.js" type="text/javascript"></script>
    <script src="../js/ChangePassword.js" type="text/javascript"></script>

    <telerik:RadCodeBlock ID="RadCodeBlock" runat="server">
        <script type="text/javascript">
            var hurl = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>' + '://' + '<%=ConfigurationManager.AppSettings["EPEServer"].ToString() %>' + ':' + '<%=ConfigurationManager.AppSettings["AppPort"].ToString() %>' + "/FoodDashboard/",
                urlPageValidation = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>' + '://' + '<%=ConfigurationManager.AppSettings["EPEServer"].ToString() %>' + ':' + '<%=ConfigurationManager.AppSettings["AppPort"].ToString() %>' + "/MasterPage/Service/Service.aspx?",
                CryptoKey = '<%=ConfigurationManager.AppSettings["CryptoKey"].ToString() %>',
                CryptoPwd = '<%=ConfigurationManager.AppSettings["CryptoIV"].ToString() %>',
                ConProtocol = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>';

            var currentUser = {
                userId: '<%=Session["UserID"] != null ? HttpUtility.JavaScriptStringEncode(Session["UserID"].ToString()) : "" %>',
                userName: '<%=Session["UserName"] != null ? HttpUtility.JavaScriptStringEncode(Session["UserName"].ToString()) : "System Administrator" %>',
                userRole: '<%=Session["UserRole"] != null ? HttpUtility.JavaScriptStringEncode(Session["UserRole"].ToString()) : "Super Admin" %>'
            };
        </script>
    </telerik:RadCodeBlock>
</head>
<body>
    <form id="form1" runat="server">
        <telerik:RadScriptManager ID="RadScriptManager" runat="server"></telerik:RadScriptManager>

        <asp:HiddenField ID="hfUserId" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="hfUserRole" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="hfUserName" runat="server" ClientIDMode="Static" />

        <div id="tutorialPopup" class="tutorial-overlay">
            <div class="tutorial-dialog">
                <div class="tutorial-dialog-header">
                    <div class="tutorial-title-group">
                        <div class="tutorial-q-badge">?</div>
                        <div>
                            <h3>Video Tutorial</h3>
                            <p>A quick walkthrough of the meal order console</p>
                        </div>
                    </div>
                    <button type="button" id="closeTutorial" class="tutorial-close-btn">&#10005;</button>
                </div>
                <div class="tutorial-video-stage">
                    <video id="tutorialVideo" controls preload="metadata">
                        <source src="/videos/AdminTutorial.mp4" type="video/mp4">
                        Your browser does not support the video tag.
                    </video>
                </div>
            </div>
        </div>

        <div id="loader" class="loader-wrapper">
            <img src="../images/Traczo.svg" alt="Traczo">
        </div>

        <div class="main-wrapper">
            <div class="main-screen-wrap">
                <div class="main-screen-inner">

                    <div class="screen-left-panel">
                        <div class="screen-left-sticky">
                            <div>
                                <div class="traczo-logo">
                                    <a href="../Index/Index.aspx">
                                        <img src="../images/Traczo.svg" alt="Traczo">
                                    </a>
                                </div>
                                <div class="hospital-img">
                                    <img src="../images/hospitaleq.jpg" alt="Hospital">
                                </div>
                                <div class="hospital-title">
                                    <h5>Welcome</h5>
                                    <h6>Burjeel Medical City (BMC)</h6>
                                    <p>Jubilee Hills, Hyderabad</p>
                                </div>
                                <div class="left-panel-menu">
                                    <ul>
                                        <li><a href="../Index/Index.aspx"><span>
                                            <img src="../images/home.png" alt="Home"></span> Home</a></li>
                                        <li><a href="#" onclick="redirectFloorwiseTrac()"><span>
                                            <img src="../images/world-map.png" alt="Map"></span> Map</a></li>
                                        <li><a href="../Track/TrackNew.aspx"><span>
                                            <img src="../images/doc.png" alt="Track"></span> Track</a></li>
                                        <li><a href="../Reports/Report.aspx"><span>
                                            <img src="../images/clipboard.png" alt="Reports"></span> Reports</a></li>
                                        <li><a href="../Planner/Planner.aspx"><span>
                                            <img src="../images/spiral-calendar.png" alt="Planner"></span> Planner</a></li>
                                        <li><a href="../Master/Porter.aspx"><span>
                                            <img src="../images/porter-master.png" alt="Operative Master"></span> Operative Master</a></li>
                                        <li><a href="../Master/Category.aspx"><span>
                                            <img src="../images/category-master.png" alt="Task Types"></span> Task Types</a></li>
                                        <li><a href="../Master/Locations.aspx"><span>
                                            <img src="../images/location.png" alt="Location Master"></span> Location Master</a></li>
                                        <li><a onclick="javascript:Bulk();" href="#"><span>
                                            <img src="../images/upload-task.png" alt="Upload Tasks"></span> Upload Tasks</a></li>
                                        <li><a href="../Master/Group.aspx"><span>
                                            <img src="../images/group-master.png" alt="Group Master"></span> Group Master</a></li>
                                        <li><a href="../Master/Remarks.aspx"><span>
                                            <img src="../images/memo.png" alt="Remarks Master"></span> Remarks Master</a></li>
                                        <li><a href="../Master/Equipment.aspx"><span>
                                            <img src="../images/Equipment.png" alt="Equipment Master"></span> Equipment Master</a></li>
                                        <li><a href="../Master/Department.aspx"><span>
                                            <img src="../images/location.png" alt="Department Master"></span> Department Master</a></li>
                                        <li><a href="../Master/Users.aspx"><span>
                                            <img src="../images/porter-master.png" alt="User Master"></span> User Master</a></li>
                                        <li><a href="../Master/Roles.aspx"><span>
                                            <img src="../images/UserRole.png" alt="Role Master"></span> Role Master</a></li>
                                        <li><a href="../Master/PerformLogs.aspx"><span>
                                            <img src="../images/priority.png" alt="Perform Logs"></span> Perform Logs</a></li>
                                        <li><a href="../RequestFood/FoodRequest.aspx"><span>
                                            <img src="../images/UserRole.png" alt="Food Request"></span> Food Request</a></li>
                                        <li><a href="../Master/Break.aspx"><span>
                                            <img src="../images/Break.png" alt="Breaks"></span> Breaks</a></li>
                                        <li><a href="../FoodDashboard/DietTypeManagement.aspx"><span>
                                            <img src="../images/DIETS.png" alt="Diet Types"></span> Diet Types</a></li>
                                        <li><a href="../FoodDashboard/MenuMaster.aspx"><span>
                                            <img src="../images/MENUS.png" alt="Menu Master"></span> Menu Master</a></li>
                                        <li><a href="../FoodDashboard/PatientDietAssignment.aspx"><span>
                                            <img src="../images/PATIENTS.png" alt="Patient"></span> Patient</a></li>
                                        <li><a href="../FoodDashboard/Kitchen.aspx"><span>
                                            <img src="../images/KITCHENS.png" alt="Kitchen"></span> Kitchen</a></li>
                                        <li><a href="../FoodDashboard/Orders.aspx"><span>
                                            <img src="../images/Orders.png" alt="Orders"></span> Orders</a></li>
                                        <li><a href="../FoodDashboard/PreOrderSheets.aspx"><span>
                                            <img src="../images/PreOrderSheets.png" alt="Pre-Order Sheets"></span> Pre-Order Sheets</a></li>
                                        <li><a href="../FoodDashboard/MenuDocket.aspx"><span>
                                            <img src="../images/MenuDocket.png" alt="Menu Docket"></span> Menu Docket</a></li>
                                        <li><a href="../FoodDashboard/Deliveries.aspx"><span>
                                            <img src="../images/Deliveries.png" alt="Deliveries"></span> Deliveries</a></li>
                                        <li><a href="../FoodDashboard/Dashboard.aspx"><span>
                                            <img src="../images/Dashboard.png" alt="Dashboard"></span> Dashboard</a></li>
                                        <li><a href="../FoodDashboard/UserManagement.aspx"><span>
                                            <img src="../images/UserManagement.png" alt="UserManagement"></span> User Management</a></li>
                                        <li><a href="../FoodDashboard/PatientSatisfaction.aspx"><span>
                                            <img src="../images/PatientSatisfaction.png" alt="PatientSatisfaction"></span> Patient Satisfaction</a></li>
                                        <li><a href="../FoodDashboard/KitchenOrderReport.aspx"><span>
                                            <img src="../images/KitchenOrderReport.png" alt="OrderReport"></span> Order Report</a></li>
                                        <li><a href="../FoodDashboard/MyStation.aspx"><span>
                                            <img src="../images/MyStation.png" alt="MyStation"></span> My Station</a></li>
                                        <li><a href="../FoodDashboard/DeliveryMaster.aspx"><span>
                                            <img src="../images/DeliveryTrack.png" alt="Delivery Master"></span> Delivery Master</a></li>
                                        <li><a href="../FoodDashboard/Assembler.aspx"><span>
                                            <img src="../images/Assembler.png" alt="Assembler"></span> Assembler</a></li>
                                        <li><a href="../FoodDashboard/DischargeFeedback.aspx"><span>
                                            <img src="../images/DischargeFeedback.png" alt="Discharge Feedback"></span> Discharge Feedback</a></li>
                                        <li><a href="../FoodDashboard/ServingMaster.aspx"><span>
                                            <img src="../images/ServingMaster.png" alt="Serving Master"></span> Serving Master</a></li>
                                        <li><a href="../FoodDashboard/AuditLog.aspx"><span>
                                            <img src="../images/AuditLog.png" alt="AuditLog"></span> Audit Log</a></li>
                                        <li class="current-menu-item"><a href="../FoodDashboard/LiveOrders.aspx"><span>
                                            <img src="../images/Orders.png" alt="Live Orders"></span> Live Orders</a></li>
                                        <li><a href="../FoodDashboard/Quality.aspx"><span>
                                            <img src="../images/Quality.png" alt="Quality"></span> Quality</a></li>
                                    </ul>
                                </div>
                            </div>
                            <br />
                            <br />
                            <br />
                            <div class="profile-link" onmouseover="HoverOpenSideBar()" onmouseout="OutOpenSideBar()">
                                <div class="profile-img"></div>
                                <div class="profile-designation">
                                    <h6><span id="spanUserName"></span>
                                        <br />
                                        <br />
                                        <span style="text-decoration: underline; font-size: 12px;">Log out</span>
                                    </h6>
                                </div>
                                <a href="../login.aspx" class="stretched-link"></a>
                                <img src="../images/User.png" class="ImgUser" onmouseover="HoverOpenSideBar()" alt="Profile" />
                                <div class="DivPassword" id="DivPassword" style="display: none" align="left">
                                    <ul class='Pmenu'>
                                        <li><a href="#" onclick="$('#ModalChangepwd').modal('show'); return false;">Change Password</a></li>
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="screen-right-panel meal-order-list-page">
                        <div class="top-user-bar">
                            <div class="top-user-bar-inner">
                                <div class="top-user-info">
                                    <span class="top-user-name" id="spndepNursname"></span>
                                    <span class="top-user-role" id="spnUserTypeLabel"></span>
                                </div>
                                <div class="top-user-divider"></div>
                                <div class="notification-wrapper">
                                    <div class="notification-bell" id="notificationBell">
                                        <img src="../images/bell-icon.png" alt="Notifications" class="bell-icon" />
                                        <span class="notification-badge" id="notificationCount">0</span>
                                    </div>
                                    <div class="notification-dropdown" id="notificationDropdown">
                                        <div class="notification-header">
                                            <h6>Notifications</h6>
                                            <button type="button" class="mark-all-read" id="markAllRead">
                                                <img src="../images/check-double-icon.png" alt="" class="check-icon" />
                                                Mark all as read
                                            </button>
                                        </div>
                                        <div class="notification-list" id="notificationList">
                                            <div class="notification-loading">Loading...</div>
                                        </div>
                                    </div>
                                </div>
                                <a href="../login.aspx" title="Logout" class="top-logout">
                                    <i class="fas fa-sign-out-alt"></i>Logout
                                </a>
                            </div>
                        </div>

                        <div class="meal-list-header">
                            <div class="meal-list-title-row">
                                <div class="meal-list-title-left">
                                    <h1>Meal Order List</h1>
                                    <button type="button" id="watchTutorial" class="btn-info-pill" title="Meal Order List Info">
                                        <i class="fas fa-info-circle"></i><span>Info</span>
                                    </button>
                                </div>

                                <div class="meal-list-controls">
                                    <input type="search" id="txtPatientSearch" name="mealPatientSearch"
                                        class="meal-search-input"
                                        placeholder="Search room, patient, MRN..."
                                        autocomplete="off" value="" readonly
                                        onfocus="this.removeAttribute('readonly');" />
                                    <label for="txtMealOrderDate" class="meal-control-label">Date</label>
                                    <input type="date" id="txtMealOrderDate" class="meal-date-input" />
                                    <label for="ddlWardSelect" class="meal-control-label">Ward</label>
                                    <select id="ddlWardSelect" class="meal-ward-select">
                                        <option value="">All Wards</option>
                                    </select>
                                    <button type="button" class="btn-meal-refresh" id="btnRefresh">
                                        <i class="fas fa-sync-alt"></i>Refresh
                                    </button>
                                </div>
                            </div>

                            <div class="meal-summary-strip" id="mealSummaryStrip">
                                <div class="summary-stat">Total Patient : <strong id="lblTotalPatient">0</strong></div>
                            </div>
                        </div>

                        <div class="meal-list-table-card">
                            <div class="meal-table-scroll">
                                <table class="meal-list-table">
                                    <thead></thead>
                                    <tbody id="tblMealOrderListBody"></tbody>
                                </table>
                            </div>
                            <div class="empty-orders-message hidden" id="emptyOrdersMessage">
                                No patient meal records found.
                            </div>
                            <div class="pagination-wrapper">
                                <div class="pagination-info" id="ordersPaginationInfo"></div>
                                <div class="pagination-container" id="ordersPagination"></div>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div class="meal-order-modal-overlay" id="mealOrderModalOverlay">
            <div class="meal-order-modal" id="mealOrderModal" role="dialog" aria-modal="true" aria-labelledby="mealModalBannerTitle">

                <div class="meal-modal-banner">
                    <div class="meal-modal-banner-title-wrap">
                        <div class="meal-modal-banner-title" id="mealModalBannerTitle">Menu</div>
                        <span class="meal-modal-mode-badge" id="mealModalModeBadge">Patient Order</span>
                    </div>
                    <button type="button" class="meal-modal-close-btn" onclick="closeMealOrderModal()" aria-label="Close">&times;</button>
                </div>

                <div class="meal-modal-scroll-body">
                    <div class="meal-patient-meta-bar">
                        <div class="meta-col"><span class="meta-label">Room - Bed</span><span class="meta-value" id="modalRoomBed">-</span></div>
                        <div class="meta-col"><span class="meta-label">Patient Name</span><span class="meta-value" id="modalPatientName">-</span></div>
                        <div class="meta-col"><span class="meta-label">Episode No</span><span class="meta-value" id="modalEpisodeNo">-</span></div>
                        <div class="meta-col"><span class="meta-label">Diet Type</span><span class="meta-value" id="modalDietType">-</span></div>
                        <div class="meta-col"><span class="meta-label">Therapeutic</span><span class="meta-value" id="modalTherapeutic">-</span></div>
                        <div class="meta-col"><span class="meta-label">Age</span><span class="meta-value" id="modalAge">-</span></div>
                        <div class="meta-col"><span class="meta-label">DOB</span><span class="meta-value" id="modalDob">-</span></div>
                        <div class="meta-col"><span class="meta-label">MRN</span><span class="meta-value" id="modalMrn">-</span></div>
                        <div class="meta-col"><span class="meta-label">Allergy</span><span class="meta-value" id="modalAllergy">-</span></div>
                    </div>

                    <div class="modal-flow-step">
                        <div class="flow-step-header">
                            <span class="flow-step-num">1</span>
                            <span class="flow-step-title">Choose Order Category &amp; Meal Serving</span>
                            <span class="flow-step-hint" id="modeFilterHint">Filtered by Patient Diet &amp; Allergies</span>
                        </div>
                        <div class="modal-mode-bar">
                            <div class="mode-seg" id="orderModeSeg">
                                <button type="button" class="mode-btn" data-mode="patient"><i class="fas fa-user-injured"></i> Patient Order</button>
                                <button type="button" class="mode-btn" data-mode="visitor"><i class="fas fa-user-friends"></i> Visitor Order</button>
                                <button type="button" class="mode-btn" data-mode="comp_patient"><i class="fas fa-gift"></i> Patient Complimentary</button>
                                <button type="button" class="mode-btn" data-mode="comp_visitor"><i class="fas fa-hand-holding-heart"></i> Visitor Complimentary</button>
                            </div>
                        </div>
                        <div class="modal-serving-bar">
                            <div class="mode-seg" id="mealSeg"></div>
                        </div>
                    </div>

                    <div class="modal-flow-step">
                        <div class="flow-step-header">
                            <span class="flow-step-num">2</span>
                            <span class="flow-step-title" id="orderBoxStepTitle">Selected Order Summary</span>
                        </div>
                        <div class="patient-ordered-box" id="patientOrderedBox">
                            <div class="patient-ordered-details">
                                <div class="patient-ordered-heading" id="patientOrderedHeading">Patient Order</div>
                                <div class="patient-ordered-summary" id="patientOrderedSummary"></div>
                                <div class="patient-ordered-info" id="patientOrderedInfo"></div>
                            </div>
                            <div class="patient-ordered-actions">
                                <button type="button" class="btn-save-selected-order" id="btnSaveSelectedOrder" onclick="saveMealOrderToServer(false)" disabled>Confirm Order</button>
                                <button type="button" class="btn-delete-order" id="btnDeleteOrder" onclick="deleteCurrentPatientOrder()">
                                    <i class="fas fa-trash-alt"></i> Delete Order
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="modal-flow-step">
                        <div class="flow-step-header">
                            <span class="flow-step-num">3</span>
                            <span class="flow-step-title">Select Menu Items</span>
                            <input type="search" id="txtModalMenuSearch" class="modal-menu-search" placeholder="Filter menu items..." autocomplete="off" />
                        </div>

                        <div class="menu-addons-section">
                            <div class="menu-addons-heading">Menu Add-Ons</div>
                            <div class="addon-group-row">
                                <div class="addon-group-label">Beverage</div>
                                <div class="addon-options-list" id="beverageOptionsList"></div>
                            </div>
                            <div class="addon-group-row">
                                <div class="addon-group-label">Dessert</div>
                                <div class="addon-options-list" id="dessertOptionsList"></div>
                            </div>
                        </div>

                        <div class="main-course-divider">
                            <span id="mainCourseTitle">Main Course Items</span>
                            <span class="main-course-count" id="mainCourseCount"></span>
                        </div>
                        <div class="main-course-grid" id="mainCourseGrid"></div>
                    </div>

                    <div class="or-divider">OR</div>

                    <div class="modal-flow-step">
                        <div class="flow-step-header">
                            <span class="flow-step-num">4</span>
                            <span class="flow-step-title">Special Custom Meal (Optional)</span>
                        </div>
                        <div class="special-customize-box">
                            <div class="special-field-row">
                                <label for="txtSpecialMenuName" class="special-field-label">Menu Name</label>
                                <input type="text" id="txtSpecialMenuName" class="special-input" maxlength="150" value="Special Order" />
                            </div>
                            <div class="special-field-row">
                                <label for="txtSpecialMenuDesc" class="special-field-label">Menu Desc</label>
                                <input type="text" id="txtSpecialMenuDesc" class="special-input" maxlength="400" placeholder="Enter custom meal description..." />
                            </div>
                            <div class="special-field-row">
                                <label for="txtSpecialOrderRemark" class="special-field-label">Order Remark</label>
                                <textarea id="txtSpecialOrderRemark" class="special-textarea" rows="2" maxlength="200" placeholder="Enter order remark..."></textarea>
                            </div>
                            <div class="special-submit-wrap">
                                <button type="button" class="btn-order-special" onclick="submitSpecialCustomizeMeal()">Order Special Customize Meal Now</button>
                            </div>
                        </div>
                    </div>

                    <div class="meal-modal-bottom-close">
                        <button type="button" class="btn-modal-close-secondary" onclick="closeMealOrderModal()">Close</button>
                    </div>
                </div>
            </div>
        </div>

        <div class="app-dialog-overlay" id="appDialogOverlay">
            <div class="app-dialog" id="appDialog" role="alertdialog" aria-modal="true" aria-labelledby="appDialogTitle" aria-describedby="appDialogMessage">
                <div class="app-dialog-icon"><i class="fas fa-trash-alt" id="appDialogIcon"></i></div>
                <h4 class="app-dialog-title" id="appDialogTitle"></h4>
                <p class="app-dialog-message" id="appDialogMessage"></p>
                <dl class="app-dialog-details" id="appDialogDetails"></dl>
                <div class="app-dialog-actions">
                    <button type="button" class="app-dialog-btn secondary" id="appDialogCancel">Cancel</button>
                    <button type="button" class="app-dialog-btn primary" id="appDialogConfirm">Confirm</button>
                </div>
            </div>
        </div>

        <div class="modal fade" id="ModalChangepwd" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered modal-fullscreen-md-down">
                <div class="modal-content">
                    <div class="modal-header">
                        <h6 class="modal-title">CHANGE PASSWORD</h6>
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">
                            <img src="../images/close-white.svg" alt="Close">
                        </button>
                    </div>
                    <div class="modal-body">
                        <table class="Custfont" cellpadding="5" cellspacing="5">
                            <tr>
                                <td>Current Password</td>
                                <td><asp:TextBox ID="TxtCurPassword" runat="server" Width="180px" class="txtpwd" ClientIDMode="Static" TextMode="Password"></asp:TextBox></td>
                            </tr>
                            <tr>
                                <td>New Password</td>
                                <td><asp:TextBox ID="TxtPassword" runat="server" Width="180px" class="txtpwd" ClientIDMode="Static" TextMode="Password"></asp:TextBox></td>
                            </tr>
                            <tr>
                                <td>Confirm Password</td>
                                <td><asp:TextBox ID="TxtConfirmPassword" runat="server" Width="180px" class="txtpwd" ClientIDMode="Static" TextMode="Password"></asp:TextBox></td>
                            </tr>
                            <tr>
                                <td colspan="2" style="text-align: right; padding-top: 12px;">
                                    <button type="button" class="btn btn-secondary" onclick="ValidatePassword()">Change Password</button>
                                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                                </td>
                            </tr>
                        </table>
                    </div>
                </div>
            </div>
        </div>

        <div class="dash-toast-notification" id="dashToastNotification">
            <i class="fas fa-check-circle"></i>
            <span id="dashToastMessage"></span>
            <button type="button" class="toast-close" onclick="HideDashToast();">&times;</button>
        </div>

        <script src="../js/style.js"></script>
    </form>
</body>
</html>
